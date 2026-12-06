import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Fragment } from 'react';
/**
 * 署名裡的每個姓名各自隔離書寫方向（dir="auto"）：阿拉伯文、希伯來文姓名放在中文或西文署名中，
 * 不會因前後的空格、標點而排錯；中文、拉丁姓名外觀不變。
 */
export function isolateNames(names, sep) {
    return names.map((n, i) => (_jsxs(Fragment, { children: [i > 0 && sep, _jsx("span", { dir: "auto", children: n })] }, i)));
}
