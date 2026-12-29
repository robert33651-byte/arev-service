// Язык — в браузере; рабочие данные — только в этой вкладке: компьютер в офисе общий.
const at = (k) => (k === 'arev.lang' ? window.localStorage : window.sessionStorage);
const A = {
  getItem: async (k) => { try { return at(k).getItem('o:' + k); } catch (e) { return null; } },
  setItem: async (k, v) => { try { at(k).setItem('o:' + k, v); } catch (e) { if (!/snap/.test(k)) throw e; } },
  removeItem: async (k) => { try { at(k).removeItem('o:' + k); } catch (e) {} },
};
export default A;
