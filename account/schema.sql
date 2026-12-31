-- حسابات نيرس بلس للعبة والاختبار: جوال وكلمة مرور واسم، ثم جولات اللعبة وإجاباتها.
-- المتصفح لا يقرأ الجداول مباشرة. يستدعي دوال np_* فقط، ومعه مفتاح جلسة يأخذه عند الدخول.
-- كلمات المرور لا تُحفظ: يُحفظ ناتج bcrypt فقط، ومن مفاتيح الجلسات يُحفظ sha256 فقط.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table public.players (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^[1-9][0-9]{7,14}$'),  -- دولي بلا علامة +، مثل 9665xxxxxxxx
  pass text not null,
  temp boolean not null default false,     -- كلمة مرور مؤقتة أصدرها المتجر، ويجب تغييرها عند الدخول
  name text not null check (char_length(name) between 2 and 30),
  admin boolean not null default false,    -- يرى صفحة الحسابات. يُفعَّل من لوحة قاعدة البيانات فقط
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  banned_at timestamptz,                   -- حساب محظور: لا يدخل ولا يُحفظ له شيء، وسجله باقٍ
  ban_reason text                          -- يظهر لصاحب الحساب
);
create index players_created_at on public.players (created_at);

create table public.sessions (
  key bytea primary key,
  player_id uuid not null references public.players on delete cascade,
  created_at timestamptz not null default now()
);
create index sessions_player on public.sessions (player_id);

create table public.misses (              -- محاولات دخول خاطئة، لإيقاف التخمين
  phone text not null,
  at timestamptz not null default now()
);
create index misses_phone_at on public.misses (phone, at);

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

create table public.mocks (                -- محاولات الاختبار التجريبي. كل سؤال فيه له رقمه نفسه في اللعبة والكتاب
  player_id uuid not null references public.players on delete cascade,
  id uuid not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,                    -- فارغ: بدأ ولم يكمل
  total smallint not null default 0 check (total between 0 and 500),
  good text[] not null default '{}',       -- أجاب عنها صحيحة
  bad text[] not null default '{}',        -- أخطأ فيها. وما تركه فارغًا ليس في أي منهما
  primary key (player_id, id),
  check (cardinality(good) + cardinality(bad) <= total)
);

alter table public.sessions enable row level security;
alter table public.misses enable row level security;
alter table public.players enable row level security;
alter table public.rounds enable row level security;
alter table public.answers enable row level security;
alter table public.mocks enable row level security;
revoke all on public.sessions, public.misses, public.players, public.rounds, public.answers, public.mocks from anon, authenticated;

create schema if not exists np;
revoke all on schema np from public, anon, authenticated;

create function np.clean_phone(p text) returns text language sql immutable set search_path = '' as $$
  select case
    when d ~ '^05[0-9]{8}$' then '966' || substr(d, 2)
    when d ~ '^5[0-9]{8}$' then '966' || d
    when d ~ '^00[1-9][0-9]{7,14}$' then regexp_replace(substr(d, 3), '^9660', '966')
    when (d ~ '^966' or t ~ '^\s*\+') and d ~ '^[1-9][0-9]{7,14}$' then regexp_replace(d, '^9660', '966')
  end
  from (select t, regexp_replace(t, '[^0-9]', '', 'g') d
    from (select translate(left(coalesce(p, ''), 40), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789') t) x) y
$$;

create function np.pass_ok(p text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(char_length(p) >= 6 and octet_length(p) <= 72, false)
$$;

create function np.clean_name(n text) returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(left(coalesce(n, ''), 200), '[[:cntrl:]\u200B-\u200F\u202A-\u202E\u2066-\u2069<>]', '', 'g'), '\s+', ' ', 'g'))
$$;

create function np.player(t text) returns public.players language sql stable set search_path = '' as $$
  select p from public.sessions s join public.players p on p.id = s.player_id where s.key = sha256(convert_to(coalesce(t, ''), 'UTF8')) and p.banned_at is null
$$;

-- لماذا لم تُقبل الجلسة: انتهت، أو الحساب محظور
create function np.denied(t text) returns jsonb language sql stable set search_path = '' as $$
  select coalesce((select jsonb_build_object('error', 'banned', 'reason', p.ban_reason)
    from public.sessions s join public.players p on p.id = s.player_id
    where s.key = sha256(convert_to(coalesce(t, ''), 'UTF8')) and p.banned_at is not null), '{"error":"bad_session"}')
$$;

create function np.open_session(p public.players) returns jsonb language plpgsql volatile set search_path = '' as $$
declare t text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into public.sessions (key, player_id) values (sha256(convert_to(t, 'UTF8')), p.id);
  update public.players set last_seen = now() where id = p.id;
  return jsonb_build_object('token', t, 'name', p.name, 'phone', p.phone, 'change', p.temp, 'admin', p.admin);
end $$;

create function public.np_login(p_phone text, p_password text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v text := np.clean_phone(p_phone); p public.players;
begin
  if v is null then return '{"error":"bad_phone"}'; end if;
  if (select count(*) from public.misses where phone = v and at > now() - interval '15 minutes') >= 8 then return '{"error":"slow"}'; end if;
  select * into p from public.players where phone = v;
  if p.id is null then return '{"error":"no_account"}'; end if;
  if extensions.crypt(left(coalesce(p_password, ''), 200), p.pass) <> p.pass then
    delete from public.misses where at < now() - interval '1 day';
    insert into public.misses (phone) values (v);
    return '{"error":"bad_password"}';
  end if;
  delete from public.misses where phone = v;
  if p.banned_at is not null then return jsonb_build_object('error', 'banned', 'reason', p.ban_reason); end if;
  return np.open_session(p);
end $$;

-- حساب جديد. إذا كان الرقم مسجلًا وكلمة مروره صحيحة يدخل صاحبه مباشرة
create function public.np_signup(p_phone text, p_name text, p_password text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v text := np.clean_phone(p_phone); n text := np.clean_name(p_name); p public.players; r jsonb;
begin
  if v is null then return '{"error":"bad_phone"}'; end if;
  if exists (select 1 from public.players where phone = v) then
    r := public.np_login(p_phone, p_password);
    return case when r->>'error' = 'bad_password' then '{"error":"taken"}' else r end;
  end if;
  if char_length(n) not between 2 and 30 then return '{"error":"bad_name"}'; end if;
  if not np.pass_ok(p_password) then return '{"error":"weak"}'; end if;
  if (select count(*) from public.players where created_at > now() - interval '10 minutes') >= 300 then return '{"error":"busy"}'; end if;
  insert into public.players (phone, name, pass) values (v, n, extensions.crypt(p_password, extensions.gen_salt('bf', 10)))
    on conflict (phone) do nothing returning * into p;
  if p.id is null then return '{"error":"taken"}'; end if;
  return np.open_session(p);
end $$;

create function public.np_logout(p_token text) returns jsonb
language sql volatile security definer set search_path = '' as $$
  delete from public.sessions where key = sha256(convert_to(coalesce(p_token, ''), 'UTF8'));
  select '{"ok":true}'::jsonb;
$$;

-- تغيير كلمة المرور يُخرج بقية الأجهزة
create function public.np_password(p_token text, p_old text, p_new text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare p public.players := np.player(p_token);
begin
  if p.id is null then return np.denied(p_token); end if;
  if not np.pass_ok(p_new) then return '{"error":"weak"}'; end if;
  if not p.temp then
    if (select count(*) from public.misses where phone = p.phone and at > now() - interval '15 minutes') >= 8 then return '{"error":"slow"}'; end if;
    if extensions.crypt(left(coalesce(p_old, ''), 200), p.pass) <> p.pass then
      insert into public.misses (phone) values (p.phone); return '{"error":"bad_password"}';
    end if;
  end if;
  update public.players set pass = extensions.crypt(p_new, extensions.gen_salt('bf', 10)), temp = false where id = p.id;
  delete from public.sessions where player_id = p.id and key <> sha256(convert_to(p_token, 'UTF8'));
  return '{"ok":true}';
end $$;

create function public.np_rename(p_token text, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v text := np.clean_name(p_name); p public.players := np.player(p_token);
begin
  if p.id is null then return np.denied(p_token); end if;
  if char_length(v) not between 2 and 30 then return '{"error":"bad_name"}'; end if;
  update public.players set name = v where id = p.id;
  return jsonb_build_object('name', v);
end $$;

-- كل ما يخص اللاعب: سجله في كل سؤال، والجولة المفتوحة، وأيامه، وآخر جولاته
create function public.np_load(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare p public.players := np.player(p_token);
begin
  if p.id is null then return np.denied(p_token); end if;
  update public.players set last_seen = now() where id = p.id;
  return jsonb_build_object(
    'name', p.name, 'phone', p.phone, 'admin', p.admin, 'since', p.created_at,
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
create function public.np_sync(p_token text, p_events jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare p public.players := np.player(p_token); e jsonb; r public.rounds; t timestamptz; k integer := 0;
begin
  if p.id is null then return np.denied(p_token); end if;
  if jsonb_typeof(p_events) is distinct from 'array' or jsonb_array_length(p_events) > 2500 or length(p_events::text) > 600000 then
    return '{"error":"bad_events"}';
  end if;
  perform 1 from public.players where id = p.id for update;
  for e in select * from jsonb_array_elements(p_events) loop
    begin
      t := least(coalesce((e->>'at')::timestamptz, now()), now());
      if e->>'t' in ('mock', 'mockend') then
        insert into public.mocks (player_id, id, started_at) values (p.id, (e->>'r')::uuid, t) on conflict do nothing;
        if e->>'t' = 'mockend' and not exists (select 1 from jsonb_array_elements_text((e->'good') || (e->'bad')) q where q !~ '^[1-6]\.[0-9]{1,3}$') then
          update public.mocks set ended_at = greatest(t, started_at), total = (e->>'total')::smallint,
            good = array(select distinct jsonb_array_elements_text(e->'good')), bad = array(select distinct jsonb_array_elements_text(e->'bad'))
          where player_id = p.id and id = (e->>'r')::uuid and ended_at is null;
        end if;
        k := k + 1; continue;
      end if;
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

-- صفحة الحسابات لنيرس بلس: لمن فُعّل له admin فقط
create function public.np_admin(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare p public.players := np.player(p_token);
begin
  if p.id is null then return np.denied(p_token); end if;
  if not p.admin then return '{"error":"not_admin"}'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.players where banned_at is null),
    'week', (select count(*) from public.players where created_at > now() - interval '7 days' and banned_at is null),
    'active', (select count(*) from public.players where last_seen > now() - interval '7 days' and banned_at is null),
    -- لكل شخص: أسئلة اللعبة ومحاولاته فيها، واختباراته المكتملة ونتيجة آخرها
    'list', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]') from (
      select x.name, x.phone, x.created_at, x.last_seen, x.banned_at is not null banned, x.admin, coalesce(a.seen, 0) seen, coalesce(a.tries, 0) tries, coalesce(a.good, 0) good,
        coalesce(r.rounds, 0) rounds, coalesce(r.wins, 0) wins, coalesce(m.mocks, 0) mocks, coalesce(m.started, 0) started, m.last
      from public.players x
      left join (select player_id, count(distinct qid) seen, count(*) tries, count(*) filter (where ok) good from public.answers group by 1) a on a.player_id = x.id
      left join (select player_id, count(*) rounds, count(*) filter (where status = 'win') wins from public.rounds where status in ('win','caught','quit') group by 1) r on r.player_id = x.id
      left join (select player_id, count(ended_at) mocks, count(*) started,
          (array_agg(round(100.0 * cardinality(good) / nullif(total, 0), 1) order by ended_at desc) filter (where ended_at is not null))[1] "last"
        from public.mocks group by 1) m on m.player_id = x.id
      order by x.created_at desc limit 5000) t),
    -- لكل سؤال: [إجابات اللعبة، خطؤها، إجابات الاختبار، خطؤها]
    'q', (select coalesce(jsonb_object_agg(qid, jsonb_build_array(gt, gw, mt, mw)), '{}') from (
      select qid, sum(gt) gt, sum(gw) gw, sum(mt) mt, sum(mw) mw from (
        select qid, count(*) gt, count(*) filter (where not ok) gw, 0 mt, 0 mw from public.answers where player_id not in (select id from public.players where banned_at is not null) group by qid
        union all select g, 0, 0, count(*), 0 from public.mocks, unnest(good) g where player_id not in (select id from public.players where banned_at is not null) group by g
        union all select b, 0, 0, count(*), count(*) from public.mocks, unnest(bad) b where player_id not in (select id from public.players where banned_at is not null) group by b) u group by qid) t),
    -- آخر 14 يومًا بتوقيت الرياض: كم شخصًا لعب، وكم شخصًا أكمل اختبارًا
    'days', (select jsonb_agg(jsonb_build_array(z.d::date, coalesce(g.n, 0), coalesce(m.n, 0)) order by z.d)
      from generate_series((now() at time zone 'Asia/Riyadh')::date - 13, (now() at time zone 'Asia/Riyadh')::date, interval '1 day') z(d)
      left join (select (a.at at time zone 'Asia/Riyadh')::date d, count(distinct a.player_id) n from public.answers a
          join public.rounds r on r.player_id = a.player_id and r.id = a.round_id
          where a.at > now() - interval '15 days' and r.status <> 'import' and a.player_id not in (select id from public.players where banned_at is not null) group by 1) g on g.d = z.d::date
      left join (select (ended_at at time zone 'Asia/Riyadh')::date d, count(distinct player_id) n from public.mocks
          where ended_at > now() - interval '15 days' and player_id not in (select id from public.players where banned_at is not null) group by 1) m on m.d = z.d::date));
end $$;

-- كلمة مرور مؤقتة لمن نسي كلمته، وتُخرجه من كل أجهزته
create function public.np_admin_reset(p_token text, p_phone text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare p public.players := np.player(p_token); x public.players; a constant text := '23456789abcdefghjkmnpqrstuvwxyz'; b bytea := extensions.gen_random_bytes(8); w text := '';
begin
  if p.id is null then return np.denied(p_token); end if;
  if not p.admin then return '{"error":"not_admin"}'; end if;
  select * into x from public.players where phone = np.clean_phone(p_phone);
  if x.id is null then return '{"error":"no_account"}'; end if;
  if x.admin then return '{"error":"is_admin"}'; end if;
  for i in 0..7 loop w := w || substr(a, get_byte(b, i) % 31 + 1, 1); end loop;
  update public.players set pass = extensions.crypt(w, extensions.gen_salt('bf', 10)), temp = true where id = x.id;
  delete from public.sessions where player_id = x.id;
  delete from public.misses where phone = x.phone;
  return jsonb_build_object('password', w, 'name', x.name, 'phone', x.phone);
end $$;

-- سجل شخص واحد بكل تفاصيله
create function public.np_admin_player(p_token text, p_phone text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare p public.players := np.player(p_token); x public.players;
begin
  if p.id is null then return np.denied(p_token); end if;
  if not p.admin then return '{"error":"not_admin"}'; end if;
  select * into x from public.players where phone = np.clean_phone(p_phone);
  if x.id is null then return '{"error":"no_account"}'; end if;
  return jsonb_build_object('name', x.name, 'phone', x.phone, 'admin', x.admin, 'created_at', x.created_at, 'last_seen', x.last_seen,
    'banned_at', x.banned_at, 'reason', x.ban_reason,
    -- لكل سؤال في اللعبة: [محاولاته، صحيحها، هل آخر محاولة صحيحة]
    'q', (select coalesce(jsonb_object_agg(qid, jsonb_build_array(tries, good, last)), '{}') from (
        select qid, count(*) tries, count(*) filter (where ok) good, case when (array_agg(ok order by at desc, n desc))[1] then 1 else 0 end last
        from public.answers where player_id = x.id group by qid) t),
    'rounds', (select count(*) from public.rounds where player_id = x.id and status in ('win','caught','quit')),
    'wins', (select count(*) from public.rounds where player_id = x.id and status = 'win'),
    'recent', (select coalesce(jsonb_agg(to_jsonb(t) order by t.at desc), '[]') from (
        select r.scope, cardinality(r.qids) total, r.status, r.ended_at at,
          (select count(*) from public.answers a where a.player_id = x.id and a.round_id = r.id) done,
          (select count(*) from public.answers a where a.player_id = x.id and a.round_id = r.id and a.ok) good
        from public.rounds r where r.player_id = x.id and r.status in ('win','caught','quit') order by r.ended_at desc limit 20) t),
    'mocks', (select coalesce(jsonb_agg(to_jsonb(t) order by t.started_at desc), '[]') from (
        select started_at, ended_at, total, good, bad from public.mocks where player_id = x.id order by started_at desc limit 20) t));
end $$;

-- حظر حساب أو إرجاعه. لا يُحذف شيء من سجله، والرقم نفسه لا يستطيع أن يسجّل من جديد
create function public.np_admin_ban(p_token text, p_phone text, p_ban boolean, p_reason text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare p public.players := np.player(p_token); x public.players; w text := nullif(left(np.clean_name(p_reason), 160), '');
begin
  if p.id is null then return np.denied(p_token); end if;
  if not p.admin then return '{"error":"not_admin"}'; end if;
  select * into x from public.players where phone = np.clean_phone(p_phone);
  if x.id is null then return '{"error":"no_account"}'; end if;
  if x.admin then return '{"error":"is_admin"}'; end if;
  update public.players set banned_at = case when p_ban then coalesce(banned_at, now()) end, ban_reason = case when p_ban then w end where id = x.id returning * into x;
  return jsonb_build_object('phone', x.phone, 'banned_at', x.banned_at, 'reason', x.ban_reason);
end $$;

revoke all on all functions in schema np from public, anon, authenticated;
revoke all on function public.np_login(text, text), public.np_signup(text, text, text), public.np_logout(text), public.np_password(text, text, text), public.np_rename(text, text), public.np_load(text), public.np_sync(text, jsonb), public.np_admin(text), public.np_admin_reset(text, text), public.np_admin_player(text, text), public.np_admin_ban(text, text, boolean, text) from public, authenticated;
grant execute on function public.np_login(text, text), public.np_signup(text, text, text), public.np_logout(text), public.np_password(text, text, text), public.np_rename(text, text), public.np_load(text), public.np_sync(text, jsonb), public.np_admin(text), public.np_admin_reset(text, text), public.np_admin_player(text, text), public.np_admin_ban(text, text, boolean, text) to anon;
