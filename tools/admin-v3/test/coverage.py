#!/usr/bin/env python3
# Что умеет только компьютер: каждая запись на сервер из admin/v2, которой нет в приложении директора,
# обязана иметь видимое место в новой админке (плитка «Այլ» / раздел решений / экран). Падает, если место не указано.
import re,os
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
rd=lambda p:open(R+'/'+p,encoding='utf-8').read()
v2=rd('admin/v2/index.html')+rd('admin/debts.js')
app=''.join(rd('mobile/src/dir/'+f) for f in os.listdir(R+'/mobile/src/dir') if f.endswith('.js'))+rd('mobile/src/SetLoc.js')+rd('mobile/src/NotesFeed.js')+rd('mobile/src/tasks.js')
calls=lambda t:set(re.findall(r"rpc\(\s*'(\w+)'",t))|{a+'.'+b for a,b in re.findall(r"from\('(\w+)'\)\s*\.(insert|update|delete|upsert)",t)}|{'fn:'+a for a in re.findall(r"action:'(\w+)'",t)}
miss=sorted(x for x in calls(v2)-calls(app) if ("'"+x+"'") not in app)
PLACE={'admin_shift_start':'Աշխ. օր՝ առանց մեքենայի','admin_shift_end':'Աշխ. օր՝ առանց մեքենայի','shift_ride':'Ուղևոր ուրիշի մեքենայում','appeal_seen':'Դիմումներ','backfill_decide':'Հետին ամսաթվով գրառումներ',
'cash_pin_reset':'PIN, Authenticator, նոր հեռախոս','cash_totp_reset':'PIN, Authenticator, նոր հեռախոս','fn:reset_pin':'PIN, Authenticator, նոր հեռախոս','fn:rename_staff':'Աշխատակցի կարգավորումներ','fn:delete_staff':'Արխիվ, կասեցում, վերադարձ','fn:restore_staff':'Արխիվ, կասեցում, վերադարձ','fn:ai':'Օդոմետրի ստուգում AI-ով',
'cash_topup':'Համալրել դրամարկղը','cash_void':'Չեղարկել դրամարկղի գրառում','debt_plan':'Գործընկերների ֆայլ, պլան, վճարումներ','partner_add':'Նոր գործընկեր','partner_update':'Գործընկերներ',
'lead_confirm':'Հաստատել հաճախորդին աշխատակցի փոխարեն','lead_stage':'Հաստատել հաճախորդին աշխատակցի փոխարեն','lead_hold':'Հետաձգել կամ մերժել հաճախորդին','lead_reject':'Հետաձգել կամ մերժել հաճախորդին','places.delete':'Ջնջել օբյեկտը',
'config.update':'Ընկերության կարգավորումներ','set_my_admin_name':'Իմ անունը և բոլոր սարքերից ելք','task_close_discussion':'Առաջադրանքներ','lead_set_location':'Հաճախորդ','place_msg_send':'Օբյեկտ'}
shell=rd('tools/admin-v3/shell.js')
no=[x for x in miss if x not in PLACE]; bad=[(x,PLACE[x]) for x in miss if x in PLACE and PLACE[x] not in shell and PLACE[x] not in('Հաճախորդ','Օբյեկտ')]
print('только на компьютере:',len(miss),'| без места:',no,'| места нет на экране:',bad)
raise SystemExit(1 if no or bad else 0)
