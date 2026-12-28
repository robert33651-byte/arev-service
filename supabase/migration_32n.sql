-- 32n: старые записи офиса — на Arev Energy (запись 783). Меняет ДАННЫЕ, применять только по отдельному слову пользователя.
-- Суммы и решения не меняются, меняется только компания у запросов офиса и у выдач по ним.
update public.cash_requests r set firm = p.firm from public.places p, public.config c
 where c.id = 1 and p.id = c.office_place and r.place_id = p.id and p.firm is not null and r.firm is distinct from p.firm;
update public.cash_ledger l set firm = p.firm from public.cash_requests r, public.places p, public.config c
 where c.id = 1 and p.id = c.office_place and r.place_id = p.id and r.issue_id = l.id and l.voided_at is null and p.firm is not null and l.firm is distinct from p.firm;
