// A `.sql` file imported by the operator's Worker is its text (wrangler.jsonc's `Text` rule).
declare module "*.sql" {
  const text: string;
  export default text;
}
