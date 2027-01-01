-- VisionAuth HOD: PROPOSED PostgreSQL / Supabase schema, row level security and RPCs.
-- NOT applied to any real database. Compare with the existing VisionAuth schema first and
-- ALTER existing tables instead of creating duplicates. Requires auth.uid() (Supabase).
create schema if not exists app;

create table departments (id uuid primary key default gen_random_uuid(), name text not null unique);
create table user_roles (user_id uuid not null, role text not null check (role in ('hod','faculty','student','admin')),
  department_id uuid references departments, primary key (user_id, role));
create table faculty (id uuid primary key default gen_random_uuid(), department_id uuid not null references departments,
  name text not null, reg_id text not null unique, email text not null, designation text not null, joining_date date not null,
  phone text, status text not null default 'Active' check (status in ('Active','On leave','Inactive')));
create unique index faculty_email on faculty (lower(email));
create table students (id uuid primary key default gen_random_uuid(), department_id uuid not null references departments,
  name text not null, prn text not null unique, email text not null);
create table divisions (id uuid primary key default gen_random_uuid(), department_id uuid not null references departments,
  academic_year text not null, year_of_study int not null check (year_of_study between 1 and 4), name text not null,
  class_teacher_id uuid references faculty, status text not null default 'Active', unique (department_id, academic_year, year_of_study, name));
create table batches (id uuid primary key default gen_random_uuid(), department_id uuid not null references departments,
  division_id uuid not null references divisions, name text not null, unique (division_id, name));
create table enrollments (student_id uuid not null references students, department_id uuid not null references departments,
  academic_year text not null, year_of_study int not null check (year_of_study between 1 and 4),
  division_id uuid references divisions, batch_id uuid references batches,
  eligible boolean not null default false,  -- set by institutional policy, never by the browser
  primary key (student_id, academic_year));
create table subjects (id uuid primary key default gen_random_uuid(), department_id uuid not null references departments,
  academic_year text not null, semester text not null check (semester in ('Odd','Even')), year_of_study int not null,
  code text not null, name text not null, description text, type text not null check (type in ('Theory','Lab')),
  credits int not null check (credits between 1 and 6), status text not null default 'Active');
create unique index subject_code on subjects (department_id, academic_year, lower(code));
create table subject_divisions (department_id uuid not null references departments, subject_id uuid not null references subjects,
  division_id uuid not null references divisions, primary key (subject_id, division_id));
create table subject_batches (department_id uuid not null references departments, subject_id uuid not null references subjects,
  batch_id uuid not null references batches, primary key (subject_id, batch_id));
create table teaching_assignments (id uuid primary key default gen_random_uuid(), department_id uuid not null references departments,
  subject_id uuid not null references subjects, division_id uuid not null references divisions, batch_id uuid references batches,
  faculty_id uuid not null references faculty, assigned_on date not null default current_date,
  unique nulls not distinct (subject_id, division_id, batch_id, faculty_id));
create table attendance_summary (department_id uuid not null references departments, student_id uuid not null references students,
  subject_id uuid not null references subjects, conducted int not null, attended int not null check (attended <= conducted),
  primary key (student_id, subject_id));  -- replace with a view over the existing attendance tables
create table promotions (id bigint generated always as identity primary key, department_id uuid not null references departments,
  student_id uuid not null references students, from_year int not null, to_year int not null, academic_year text not null,
  approved_by uuid not null, created_at timestamptz not null default now(), unique (student_id, academic_year));
create table non_promotions (id bigint generated always as identity primary key, department_id uuid not null references departments,
  student_id uuid not null references students, academic_year text not null, reason text not null check (length(trim(reason)) >= 10),
  evidence_path text not null, remarks text, recorded_by uuid not null, created_at timestamptz not null default now(),
  unique (student_id, academic_year));
create table audit_log (id bigint generated always as identity primary key, department_id uuid not null, user_id uuid,
  at timestamptz not null default now(), action text not null, module text not null, record_id text, old_value jsonb, new_value jsonb);

-- The department ALWAYS comes from the session, never from a request parameter.
create function app.hod_department() returns uuid language sql stable security definer set search_path = public as
$$ select department_id from user_roles where user_id = auth.uid() and role = 'hod' $$;

-- Read-only for the client: every table gets one SELECT policy. Writes go through the RPCs below.
do $$ declare t text; begin
  foreach t in array array['faculty','students','divisions','batches','enrollments','subjects','subject_divisions','subject_batches',
    'teaching_assignments','attendance_summary','promotions','non_promotions','audit_log'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy hod_read on %I for select to authenticated using (department_id = app.hod_department())', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
  end loop;
end $$;
alter table departments enable row level security;
alter table user_roles enable row level security;  -- no client policies: only an administrator manages roles
revoke all on departments, user_roles from anon, authenticated;

create function app.audit() returns trigger language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(coalesce(new, old));
begin
  insert into audit_log (department_id, user_id, action, module, record_id, old_value, new_value)
  values ((r->>'department_id')::uuid, auth.uid(), tg_op, tg_table_name, coalesce(r->>'id', r->>'student_id'),
    case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['faculty','divisions','batches','enrollments','subjects','teaching_assignments','promotions','non_promotions'] loop
    execute format('create trigger audit after insert or update or delete on %I for each row execute function app.audit()', t);
  end loop;
end $$;

-- Bulk promotion is one transaction: any failure rolls back every student.
create function public.promote_students(p_students uuid[], p_from text, p_to text) returns int
language plpgsql security definer set search_path = public as $$
declare dept uuid := app.hod_department(); sid uuid; e enrollments;
begin
  if dept is null then raise exception 'not authorised' using errcode = '42501'; end if;
  foreach sid in array p_students loop
    select * into e from enrollments where student_id = sid and academic_year = p_from and department_id = dept for update;
    if not found or not e.eligible or e.year_of_study >= 4
       or exists (select 1 from non_promotions where student_id = sid and academic_year = p_from) then
      raise exception 'student % cannot be promoted', sid using errcode = '22023';
    end if;
    insert into promotions (department_id, student_id, from_year, to_year, academic_year, approved_by)
      values (dept, sid, e.year_of_study, e.year_of_study + 1, p_to, auth.uid());
    insert into enrollments (student_id, department_id, academic_year, year_of_study) values (sid, dept, p_to, e.year_of_study + 1);
  end loop;
  return coalesce(array_length(p_students, 1), 0);
end $$;

create function public.record_non_promotion(p_student uuid, p_year text, p_reason text, p_evidence text, p_remarks text default null)
returns void language plpgsql security definer set search_path = public as $$
declare dept uuid := app.hod_department();
begin
  if dept is null or not exists (select 1 from enrollments where student_id = p_student and academic_year = p_year and department_id = dept) then
    raise exception 'not authorised' using errcode = '42501'; end if;
  if exists (select 1 from promotions p where p.student_id = p_student and p.academic_year > p_year) then
    raise exception 'already promoted' using errcode = '22023'; end if;
  -- evidence must be an object the server stored under this department's private folder
  if p_evidence not like dept::text || '/%' or p_evidence like '%..%' then raise exception 'invalid evidence' using errcode = '22023'; end if;
  insert into non_promotions (department_id, student_id, academic_year, reason, evidence_path, remarks, recorded_by)
    values (dept, p_student, p_year, p_reason, p_evidence, p_remarks, auth.uid());
end $$;

create function public.add_faculty(p_name text, p_reg_id text, p_email text, p_designation text, p_joining date, p_phone text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare dept uuid := app.hod_department(); new_id uuid;
begin
  if dept is null then raise exception 'not authorised' using errcode = '42501'; end if;
  insert into faculty (department_id, name, reg_id, email, designation, joining_date, phone)
    values (dept, p_name, p_reg_id, p_email, p_designation, p_joining, p_phone) returning id into new_id;
  return new_id;
end $$;

create function public.save_assignment(p_subject uuid, p_division uuid, p_faculty uuid, p_batch uuid default null, p_id uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare dept uuid := app.hod_department(); s subjects; new_id uuid;
begin
  select * into s from subjects where id = p_subject and department_id = dept;
  if not found or not exists (select 1 from faculty where id = p_faculty and department_id = dept)
    or not exists (select 1 from subject_divisions where subject_id = p_subject and division_id = p_division and department_id = dept) then
    raise exception 'not authorised' using errcode = '42501'; end if;
  if (s.type = 'Lab' and not exists (select 1 from subject_batches sb join batches b on b.id = sb.batch_id
        where sb.subject_id = p_subject and b.id = p_batch and b.division_id = p_division))
     or (s.type = 'Theory' and p_batch is not null) then raise exception 'invalid batch' using errcode = '22023'; end if;
  if p_id is null then
    insert into teaching_assignments (department_id, subject_id, division_id, batch_id, faculty_id)
      values (dept, p_subject, p_division, p_batch, p_faculty) returning id into new_id;
  else
    update teaching_assignments set subject_id = p_subject, division_id = p_division, batch_id = p_batch, faculty_id = p_faculty
      where id = p_id and department_id = dept returning id into new_id;
    if new_id is null then raise exception 'not authorised' using errcode = '42501'; end if;
  end if;
  return new_id;
end $$;

revoke all on all functions in schema public from public, anon;
grant usage on schema public, app to authenticated;
grant execute on function public.promote_students, public.record_non_promotion, public.add_faculty, public.save_assignment to authenticated;
grant execute on function app.hod_department to authenticated;

-- STILL TO WRITE against the real schema: save_subject, save_division, save_batch, assign_batch_students,
-- remove_assignment, update_faculty, snapshot reads, and private Storage policies for evidence files.
