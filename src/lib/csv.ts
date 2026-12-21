// CSV em pt-BR: separador ';', UTF-8 com BOM (abre direto no Excel/LibreOffice)

/** Baixa um arquivo CSV a partir de linhas de campos. */
export function baixarCSV(arquivo: string, linhas: (string | number)[][]): void {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '\uFEFF' + linhas.map((l) => l.map(esc).join(';')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = arquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Lê um CSV (aceita aspas, detecta ';' ou ',') → linhas de campos. */
export function lerCSV(texto: string): string[][] {
  const linhas = texto
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (!linhas.length) return [];
  const sep =
    (linhas[0].match(/;/g)?.length ?? 0) >= (linhas[0].match(/,/g)?.length ?? 0)
      ? ';'
      : ',';
  return linhas.map((linha) => {
    const out: string[] = [];
    let campo = '';
    let aspas = false;
    for (let i = 0; i < linha.length; i++) {
      const ch = linha[i];
      if (aspas) {
        if (ch === '"' && linha[i + 1] === '"') {
          campo += '"';
          i++;
        } else if (ch === '"') {
          aspas = false;
        } else {
          campo += ch;
        }
      } else if (ch === '"') {
        aspas = true;
      } else if (ch === sep) {
        out.push(campo);
        campo = '';
      } else {
        campo += ch;
      }
    }
    out.push(campo);
    return out.map((c) => c.trim());
  });
}

/** 'dd/mm/aaaa' ou 'yyyy-mm-dd' → 'yyyy-mm-dd' (null se não for data). */
export function dataISO(v: string): string | null {
  const s = v.trim();
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return null;
}
