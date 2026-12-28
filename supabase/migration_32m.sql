-- 32m: включить запрет «расход без объекта или без вида». Применять ПОСЛЕДНИМ: когда касса, сайт и все телефоны обновлены.
-- Там же офис становится общим и в карточке объекта (раньше приложение работников показывало только объекты двух компаний).
do $$ begin if (select office_place from public.config where id = 1) is null then raise exception 'офис не задан (config.office_place)'; end if; end $$;
update public.places set firm = 'common' where id = (select office_place from public.config where id = 1) and firm is distinct from 'common';
update public.config set req_strict = true where id = 1;
