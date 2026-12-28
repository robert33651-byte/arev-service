-- 32m: включить запрет «расход без объекта или без вида». Применять ПОСЛЕДНИМ: когда касса, сайт и все телефоны обновлены.
do $$ begin if (select office_place from public.config where id = 1) is null then raise exception 'офис не задан (config.office_place)'; end if; end $$;
update public.config set req_strict = true where id = 1;
