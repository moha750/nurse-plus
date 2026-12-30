-- لاعبو لعبة نيرس بلس: اسم، ورمز شخصي، وجولات، وإجابات.
-- المتصفح لا يقرأ الجداول مباشرة. يستدعي الدوال np_join و np_load و np_sync و np_rename فقط، ومعه رمز اللاعب.

create table public.settings (
  one boolean primary key default true check (one),
  open_signup boolean not null default true   -- true: أي شخص يدخل اسمه ويلعب. false: لا بد من رمز صادر مسبقًا (رمز الشراء)
);
insert into public.settings default values;

create table public.players (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^NP[2-9A-HJKMNP-Z]{8}$'),
  name text check (char_length(name) between 2 and 30),  -- فارغ: رمز صدر ولم يُستخدم بعد
  note text,                                             -- لمن صدر الرمز أو رقم الطلب، يكتبه صاحب المتجر
  blocked boolean not null default false,
  created_at timestamptz not null default now(),
  activated_at timestamptz,
  last_seen timestamptz
);
create index players_created_at on public.players (created_at);

create table public.rounds (
  player_id uuid not null references public.players on delete cascade,
  id uuid not null,
  scope jsonb not null default '{}',
  qids text[] not null,
  max_hp smallint not null default 3,
  hp smallint not null default 3,
  coins integer not null default 0,
  status text not null default 'open' check (status in ('open','win','caught','quit','left','import')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  primary key (player_id, id)
);
create unique index rounds_one_open on public.rounds (player_id) where status = 'open';

create table public.answers (
  player_id uuid not null,
  round_id uuid not null,
  n smallint not null,
  qid text not null check (qid ~ '^[1-6]\.[0-9]{1,3}$'),
  picked smallint[] not null default '{}',
  ok boolean not null,
  late boolean not null default false,
  at timestamptz not null default now(),
  primary key (player_id, round_id, n),
  foreign key (player_id, round_id) references public.rounds on delete cascade
);

alter table public.settings enable row level security;
alter table public.players enable row level security;
alter table public.rounds enable row level security;
alter table public.answers enable row level security;
revoke all on public.settings, public.players, public.rounds, public.answers from anon, authenticated;

create schema if not exists np;
revoke all on schema np from public, anon, authenticated;

create function np.new_code() returns text language plpgsql volatile set search_path = '' as $$
declare a constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; b bytea; c text;
begin
  loop
    b := uuid_send(gen_random_uuid()); c := 'NP';
    for i in 0..7 loop
      c := c || substr(a, get_byte(b, case when i < 6 then i else i + 4 end) % 31 + 1, 1);
    end loop;
    exit when not exists (select 1 from public.players where code = c);
  end loop;
  return c;
end $$;

create function np.clean_code(c text) returns text language sql immutable set search_path = '' as $$
  select case when length(x) = 8 then 'NP' || x else x end
  from (select upper(regexp_replace(left(coalesce(c, ''), 40), '[^0-9A-Za-z]', '', 'g')) x) t
$$;

create function np.clean_name(n text) returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(left(coalesce(n, ''), 200), '[[:cntrl:]\u200B-\u200F\u202A-\u202E\u2066-\u2069<>]', '', 'g'), '\s+', ' ', 'g'))
$$;

create function np.player(c text) returns public.players language sql stable set search_path = '' as $$
  select p from public.players p where p.code = np.clean_code(c) and not p.blocked
$$;

-- لاعب جديد باسمه، أو أول استخدام لرمز صادر مسبقًا
create function public.np_join(p_name text, p_code text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v text := np.clean_name(p_name); p public.players;
begin
  if char_length(v) not between 2 and 30 then return '{"error":"bad_name"}'; end if;
  if coalesce(p_code, '') <> '' then
    p := np.player(p_code);
    if p.id is null then return '{"error":"bad_code"}'; end if;
    if p.name is null then
      update public.players set name = v, activated_at = now(), last_seen = now() where id = p.id;
    end if;
    return jsonb_build_object('code', p.code);
  end if;
  if not (select open_signup from public.settings) then return '{"error":"need_code"}'; end if;
  if (select count(*) from public.players where created_at > now() - interval '10 minutes') >= 300 then
    return '{"error":"busy"}';
  end if;
  insert into public.players (code, name, activated_at, last_seen) values (np.new_code(), v, now(), now()) returning * into p;
  return jsonb_build_object('code', p.code);
end $$;

create function public.np_rename(p_code text, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v text := np.clean_name(p_name); p public.players := np.player(p_code);
begin
  if p.id is null then return '{"error":"bad_code"}'; end if;
  if char_length(v) not between 2 and 30 then return '{"error":"bad_name"}'; end if;
  update public.players set name = v, activated_at = coalesce(activated_at, now()) where id = p.id;
  return jsonb_build_object('name', v);
end $$;

-- كل ما يخص اللاعب: سجله في كل سؤال، والجولة المفتوحة، وأيامه، وآخر جولاته
create function public.np_load(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare p public.players := np.player(p_code);
begin
  if p.id is null then return '{"error":"bad_code"}'; end if;
  update public.players set last_seen = now() where id = p.id;
  return jsonb_build_object(
    'code', p.code, 'name', p.name, 'since', p.created_at,
    'q', (select coalesce(jsonb_object_agg(qid, jsonb_build_array(tries, good, last)), '{}') from (
        select qid, count(*) tries, count(*) filter (where ok) good,
          case when (array_agg(ok order by at desc, n desc))[1] then 1 else 0 end last
        from public.answers where player_id = p.id group by qid) t),
    'open', (select jsonb_build_object('id', r.id, 'scope', r.scope, 'ids', r.qids, 'max', r.max_hp, 'hp', r.hp, 'coins', r.coins,
        'log', (select coalesce(jsonb_agg(jsonb_build_object('a', a.picked, 'ok', a.ok, 'late', a.late) order by a.n), '[]')
                from public.answers a where a.player_id = p.id and a.round_id = r.id))
      from public.rounds r where r.player_id = p.id and r.status = 'open'),
    'played', (select count(*) from public.rounds where player_id = p.id and status in ('win','caught','quit')),
    'wins', (select count(*) from public.rounds where player_id = p.id and status = 'win'),
    'days', (select coalesce(jsonb_agg(d order by d desc), '[]') from (
        select distinct (a.at at time zone 'Asia/Riyadh')::date d from public.answers a
        join public.rounds r on r.player_id = a.player_id and r.id = a.round_id
        where a.player_id = p.id and r.status <> 'import' order by d desc limit 400) t),
    'recent', (select coalesce(jsonb_agg(to_jsonb(t) order by t.at desc), '[]') from (
        select r.scope, cardinality(r.qids) total, r.status, r.ended_at at,
          (select count(*) from public.answers a where a.player_id = p.id and a.round_id = r.id) done,
          (select count(*) from public.answers a where a.player_id = p.id and a.round_id = r.id and a.ok) good
        from public.rounds r where r.player_id = p.id and r.status in ('win','caught','quit')
        order by r.ended_at desc limit 10) t));
end $$;

-- حفظ ما جرى في اللعب. إعادة إرسال الحدث نفسه لا تكرره، فيُحفظ اللعب بلا اتصال ثم يُرسل لاحقًا.
create function public.np_sync(p_code text, p_events jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare p public.players := np.player(p_code); e jsonb; r public.rounds; t timestamptz; k integer := 0;
begin
  if p.id is null then return '{"error":"bad_code"}'; end if;
  if jsonb_typeof(p_events) is distinct from 'array' or jsonb_array_length(p_events) > 2500 or length(p_events::text) > 600000 then
    return '{"error":"bad_events"}';
  end if;
  perform 1 from public.players where id = p.id for update;
  for e in select * from jsonb_array_elements(p_events) loop
    begin
      t := least(coalesce((e->>'at')::timestamptz, now()), now());
      if e->>'t' = 'round' then
        if exists (select 1 from public.rounds where player_id = p.id and id = (e->>'r')::uuid) then continue; end if;
        if jsonb_array_length(e->'ids') not between 1 and 2000 or length((e->'scope')::text) > 20000 then continue; end if;
        update public.rounds set status = 'left', ended_at = t where player_id = p.id and status = 'open';
        insert into public.rounds (player_id, id, scope, qids, max_hp, hp, started_at)
        values (p.id, (e->>'r')::uuid, coalesce(e->'scope', '{}'), array(select jsonb_array_elements_text(e->'ids')),
          (e->>'max')::smallint, (e->>'max')::smallint, t);
      else
        select * into r from public.rounds where player_id = p.id and id = (e->>'r')::uuid;
        if r.id is null then continue; end if;
        if e->>'t' = 'answer' then
          if (e->>'n')::int not between 0 and cardinality(r.qids) - 1 then continue; end if;
          insert into public.answers (player_id, round_id, n, qid, picked, ok, late, at)
          values (p.id, r.id, (e->>'n')::smallint, r.qids[(e->>'n')::int + 1],
            array(select jsonb_array_elements_text(e->'a')::smallint), (e->>'ok')::boolean, coalesce((e->>'late')::boolean, false), t)
          on conflict do nothing;
        end if;
        if r.status = 'open' and e->>'t' in ('answer', 'state', 'end') and e ? 'hp' and e ? 'coins' then
          update public.rounds set hp = greatest(0, (e->>'hp')::smallint), coins = greatest(0, (e->>'coins')::int),
            status = case when e->>'t' = 'end' then e->>'how' else 'open' end,
            ended_at = case when e->>'t' = 'end' then t end
          where player_id = p.id and id = r.id;
        end if;
      end if;
      k := k + 1;
    exception when data_exception or integrity_constraint_violation then null; -- حدث تالف: نتجاوزه ولا نوقف الباقي
    end;
  end loop;
  update public.players set last_seen = now() where id = p.id;
  return jsonb_build_object('saved', k);
end $$;

-- لصاحب المتجر فقط، من لوحة قاعدة البيانات: select * from np.make_codes(100, 'سلة دفعة 1');
create function np.make_codes(p_count integer, p_note text default null) returns setof text
language plpgsql volatile set search_path = '' as $$
declare c text;
begin
  for i in 1..least(p_count, 5000) loop
    insert into public.players (code, note) values (np.new_code(), p_note) returning code into c;
    return next 'NP-' || substr(c, 3, 4) || '-' || substr(c, 7, 4);
  end loop;
end $$;

-- نظرة سريعة على اللاعبين من لوحة قاعدة البيانات
create view np.overview with (security_invoker = on) as
select p.name, p.code, p.note, p.activated_at, p.last_seen,
  count(distinct a.qid) as questions_seen, count(a.*) as answers,
  round(100.0 * count(*) filter (where a.ok) / nullif(count(a.*), 0)) as percent_correct
from public.players p left join public.answers a on a.player_id = p.id
group by p.id order by p.last_seen desc nulls last;

revoke all on all functions in schema np from public, anon, authenticated;
revoke all on function public.np_join(text, text), public.np_rename(text, text), public.np_load(text), public.np_sync(text, jsonb) from public, authenticated;
grant execute on function public.np_join(text, text), public.np_rename(text, text), public.np_load(text), public.np_sync(text, jsonb) to anon;
