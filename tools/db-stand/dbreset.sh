#!/bin/bash
# пересоздаёт локальную базу t1: заглушки Supabase + ALL.sql (+ дополнительные файлы из аргументов)
P="psql -h /tmp/pgrun -p 5433 -U pgtest -q"
$P -d postgres -c "drop database if exists t1" -c "create database t1" 2>&1 | grep -v NOTICE
$P -d t1 -f /home/claude/cl/stubs.sql 2>&1 | grep -v "WAL\|wal_level\|HINT"
$P -d t1 -f /home/claude/arev-service/supabase/ALL.sql > /tmp/all_out.txt 2>&1
echo "ALL.sql errors: $(grep -c ERROR /tmp/all_out.txt)"; grep ERROR /tmp/all_out.txt | cut -c1-200 | head -5
for f in "$@"; do $P -d t1 -f "$f" > /tmp/extra_out.txt 2>&1; echo "$f errors: $(grep -c ERROR /tmp/extra_out.txt)"; grep ERROR /tmp/extra_out.txt | cut -c1-240 | head -8; done
