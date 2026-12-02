// Name handling for matching M-PESA senders to known payers.

/** "  Mary  w. Njeri " -> "MARY W NJERI": upper-case, punctuation dropped, single spaces. */
export function normalizeName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Last three visible digits of a masked phone ("0712***678" -> "678"), used to tell same-name payers apart. */
export function phoneTail(masked: string | null | undefined): string {
  const digits = (masked ?? "").replace(/\D/g, "");
  return digits.slice(-3);
}

/** "MARY W NJERI" -> "Mary W Njeri" for display and for new member names. */
export function titleCase(name: string): string {
  return normalizeName(name)
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase());
}
