/** ORCID / ISNI 的 ISO 7064 11,2 校驗位。 */
export function mod112Ok(id) {
    const digits = id.replace(/^https:\/\/orcid\.org\//i, '').replace(/[-\s]/g, '').toUpperCase();
    if (!/^\d{15}[\dX]$/.test(digits))
        return false;
    let total = 0;
    for (const ch of digits.slice(0, 15))
        total = (total + Number(ch)) * 2;
    const check = (12 - (total % 11)) % 11;
    return digits[15] === (check === 10 ? 'X' : String(check));
}
