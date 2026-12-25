// A fixture: an app screen that ends a subscription for its money back, which a noPurchase block may
// not.
export function CoolOffScreen({ courses }: { courses: { useCoolOff(): unknown } }) {
  return courses.useCoolOff();
}
