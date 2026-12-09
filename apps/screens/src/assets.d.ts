// A picture a preview shows: Vite gives its address.
declare module "*.png" {
  const url: string;
  export default url;
}
