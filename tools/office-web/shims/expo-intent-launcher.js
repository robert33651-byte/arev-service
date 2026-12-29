import { saveAs } from './expo-file-system';
export async function startActivityAsync(_a, o) { saveAs(o.data); return { resultCode: -1 }; }
