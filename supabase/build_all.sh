#!/bin/sh
# Собирает supabase/ALL.sql — один файл со всей базой. Запускать после изменения любого .sql.
cd "$(dirname "$0")"
{
  echo "-- Arev Service — ВСЯ база одним файлом. Собран автоматически из schema.sql и миграций ($(date +%Y-%m-%d))."
  echo "-- Supabase → SQL Editor → New query → вставить целиком → Run. Можно запускать повторно, данные не удаляются."
  echo "-- Порядок внутри: schema → tasks v2 → tasks geo → tasks v3 → admin name → talks → registry → cash → task files → requests → simplify → recurring."
  for f in schema.sql migration_tasks_v2.sql migration_tasks_v2_geo.sql migration_tasks_v3.sql migration_admin_name.sql migration_talks.sql migration_registry.sql migration_cash.sql migration_task_files.sql migration_requests.sql migration_simplify.sql migration_recurring.sql migration_appeals.sql migration_places_add.sql migration_cash_partner.sql migration_partners.sql migration_obj_orders.sql migration_obj_pay.sql migration_web_task_review.sql migration_leaves.sql migration_vehicles.sql migration_exp_edit.sql migration_leads.sql migration_ack_links.sql migration_pay_ack.sql migration_firms.sql migration_ride.sql migration_debts.sql migration_debts2.sql migration_debts3.sql migration_nocar.sql migration_place_admin.sql migration_clients.sql migration_worker3.sql; do
    echo; echo "-- ==================================================================="; echo "-- >>> $f"; echo "-- ==================================================================="; cat "$f"
  done
} > ALL.sql
echo "ALL.sql: $(wc -l < ALL.sql) строк"
