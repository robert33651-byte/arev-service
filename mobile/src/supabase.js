import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, STAFF_EMAIL_DOMAIN } from './config';

import { tr } from './i18n';
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

AppState.addEventListener('change', (s) => {
  if (s === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

// +374 91 123456, 091 123456, 91123456 → 37491123456
export function normPhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 9 && d.startsWith('0')) d = '374' + d.slice(1);
  if (d.length === 8) d = '374' + d;
  return d;
}
export const phoneEmail = (phone) => normPhone(phone) + '@' + STAFF_EMAIL_DOMAIN;

const ERR = {
  HAS_LOCATION: 'Место уже указано. Изменить его может офис.',
  BAD_LOCATION: 'Точка вне Армении. Поставьте место на карте ещё раз.',
  NOT_REGISTERED: 'Сначала заполните анкету.',
  NOT_APPROVED: 'Руководитель ещё не подтвердил вашу анкету.',
  OTHER_DEVICE: 'Вы зарегистрированы на другом телефоне. Обратитесь к руководителю.',
  MOCK_LOCATION: 'На телефоне включена подмена местоположения. Отключите её, иначе отметка невозможна. Руководитель получил уведомление.',
  PHOTO_NOT_FOUND: 'Фото не загрузилось. Сфотографируйте ещё раз.',
  PHOTO_TOO_OLD: 'Фото устарело. Сфотографируйте ещё раз.',
  PHOTO_USED: 'Это фото уже использовано для другой отметки. Сфотографируйте ещё раз.',
  PLACE_FIXED: 'Место задачи указал руководитель. Чтобы изменить его, напишите в задаче.',
  NO_PLACE: 'Место не найдено. Обновите экран.',
  NEED_PLACE: 'Выберите место из списка или отметьте своё местоположение.',
  NO_OPEN_DISCUSSION: 'Вопрос уже закрыт.',
  CANNOT_COMPLETE: 'Эту задачу сейчас нельзя завершить. Обновите экран.',
  NEED_ODO: 'Введите показания одометра.',
  SHIFT_ALREADY_OPEN: 'Рабочий день уже идёт.',
  NO_OPEN_SHIFT: 'Сначала отметьте начало рабочего дня.',
  ODO_LESS_THAN_START: 'Показания меньше, чем утром. Проверьте цифры.',
  ACTIVE_ORDER: 'Сначала завершите текущий заказ.',
  ON_LEAVE: 'Вы в отлучке. Сначала нажмите «Вернулся» в разделе «Отпроситься».',
  NEED_LITERS: 'Укажите, сколько залито.',
  ALREADY_TAKEN: 'Этот заказ уже взял другой сотрудник.',
  CANNOT_REFUSE: 'От этого заказа уже нельзя отказаться.',
  NOT_YOUR_TICKET: 'Это не ваш заказ.',
  WRONG_STEP: 'Этот шаг сейчас недоступен. Обновите экран.',
  NEED_PHOTOS: 'Нужно хотя бы одно фото до и одно после работы.',
  NEED_PRICE: 'Укажите сумму.',
  NOT_ONSITE: 'Это можно сделать, только когда по заказу нажато «Я на месте».',
  NEED_CONSENT: 'Отметьте, что клиент согласен на запись.',
  TOO_SHORT: 'Запись слишком короткая.',
  NEED_OBJECT: 'Укажите объект: имя клиента или адрес.',
  NEED_SUPPLIER: 'Укажите магазин или поставщика.',
  NEED_LINES: 'Укажите, что купили: название и количество.',
  NEED_AMOUNT: 'Укажите сумму из чека.',
  BAD_TICKET: 'Этот заказ уже завершён или не ваш.',
  CANNOT_DELIVER: 'Эта закупка уже отмечена.',
  BAD_USED: 'Проверьте количество: от 0 до купленного.',
  PURCHASE_NOT_DELIVERED: 'Сначала отметьте на объекте докупленный материал (блок «Материал для заказа»).',
  NEED_NAME_PHONE: 'Укажите имя и телефон.',
  NOT_YOUR_TASK: 'Это не ваша задача.',
  WRONG_STATUS: 'Статус задачи уже изменился. Обновите список.',
  TASK_CLOSED: 'Задача уже закрыта менеджером.',
  EMPTY: 'Напишите сообщение.',
  NEED_FILE: 'Файл не загрузился. Повторите.',
  NEED_TITLE: 'Напишите, что нужно сделать.',
  WRONG_KIND: 'Не удалось отправить. Повторите.',
  NOT_CASHIER: 'Эта операция доступна только кассиру.',
  BAD_AMOUNT: 'Неверная сумма.',
  BAD_KIND: 'Выберите, на что нужны деньги.',
  CASHIER_CANNOT: 'Кассир не просит деньги у самого себя.',
  BAD_VEHICLE: 'Эта машина недоступна. Выберите другую.',
  TOO_MANY: 'Слишком много машин. Попросите директора убрать лишние.',
  NEED_PURPOSE: 'Укажите, за что выдаются деньги.',
  NEED_PLACE: 'Выберите объект.',
  NEED_KIND: 'Выберите вид расхода.',
  FUEL_OFFICE: 'Топливо оформляется только через офис.',
  BAD_RECIPIENT: 'Этому сотруднику выдать нельзя.',
  NEED_NOTE: 'Напишите комментарий.',
  CANNOT_VOID: 'Эту выдачу уже нельзя отменить.',
  NOT_HOLDER: 'Этот объект сейчас не у вас.',
  STAGE_CLOSED: 'Этап уже закрыт — удалить нельзя.',
  NEED_PHOTO: 'Сначала сфотографируйте работу на этом этапе.',
  NEED_STAFF: 'Выберите, кому передать.',
  ALREADY_DONE: 'Работа по объекту уже завершена.',
  NEED_FIRM: 'У объекта не выбрана фирма. Скажите кассиру.',
  MIC_DENIED: 'Нет доступа к микрофону. Разрешите его в настройках телефона.',
};
export function errText(e) {
  const m = (e && (e.error || e.message)) || String(e || '');
  for (const k of Object.keys(ERR)) if (m.includes(k)) return tr(ERR[k]);
  if (/Invalid login credentials/i.test(m)) return tr('Неверный телефон или PIN-код.');
  if (/already registered|already been registered/i.test(m)) return tr('Этот номер уже зарегистрирован. Войдите с PIN-кодом.');
  if (/Password should be/i.test(m)) return tr('PIN-код должен быть не короче 6 цифр.');
  if (/Network request failed|fetch/i.test(m)) return tr('Нет интернета. Проверьте связь и повторите.');
  return tr('Ошибка: ') + m;
}

// Вызов серверной функции. Сервер возвращает {error: 'КОД'} или данные.
export async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  if (data && typeof data === 'object' && !Array.isArray(data) && data.error) throw new Error(data.error);
  return data;
}
