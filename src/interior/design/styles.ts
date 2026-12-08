/** 載入正文模板 3.0 的共用底層與各款模板的 template.css（主程式、樣張庫、設計樣張共用）。 */
import '../../../design/interior/_shared/v3-base.css';
import.meta.glob('/design/interior/*/template.css', { eager: true });
// 正文樣式系統 3.0 的各款樣式：放在母版之後載入
import '../styles/presets.css';
import '../styles/vertical-presets.css';
