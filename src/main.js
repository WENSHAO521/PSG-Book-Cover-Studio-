import { jsx as _jsx } from "react/jsx-runtime";
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import './template/jacket.css';
import './template/volume-marks.css';
import './cover/masters/cover-masters.css';
import './interior/interior.css';
import './interior/masters/masters.css';
import './interior/design/styles';
import './styles/colophon.css';
import './styles/app.css';
import './styles/ui2.css';
import { App } from './ui/App';
import { applyTheme, loadTheme } from './ui/theme';
import { markFontCssLoaded } from './ui/fontCss';
applyTheme(loadTheme());
createRoot(document.getElementById('root')).render(_jsx(StrictMode, { children: _jsx(App, {}) }));
// 字型樣式表很大（上千個 unicode-range 切片的宣告），另外非同步載入，不擋住首屏。
void import('./styles/fonts.css').then(markFontCssLoaded, markFontCssLoaded);
// 本機匯入的自訂字體（IndexedDB）：只建立 Blob 網址與 @font-face 宣告，書稿真的用到才下載解碼。
void import('./ui/customFontStore').then((m) => m.loadCustomFonts());
