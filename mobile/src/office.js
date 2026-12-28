// Офис — «наш объект», через который идут топливо, расходы офиса и деньги директора (config.office_place, миграция 32l).
// Номер ставит загрузка приложения; пока он не известен, стикера «Топливо» нигде нет.
let id = null;
export const setOffice = (cfg) => { id = (cfg && cfg.office_place) || null; };
export const officeId = () => id;
export const isOffice = (p) => !!id && !!p && p.id === id;
// какие виды расхода бывают у объекта: стройка — три, офис — топливо или прочее, остальные «наши» — вид не нужен
export const kindsOf = (p) => (isOffice(p) ? ['fuel', ''] : !p || p.dir_own ? [] : ['crew', 'machinery', 'materials']);
export const needKind = (p) => !!p && !p.dir_own;
