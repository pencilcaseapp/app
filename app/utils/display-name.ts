/*
 * A saved name can be an empty string (the account form submits one when
 * the field is cleared), so it falls back on that too, not only on null.
 */
export function getDisplayName(person: { name: string | null; email: string }) {
  return person.name || person.email;
}
