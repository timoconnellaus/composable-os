import { expect } from "vitest";
import { create, type Journey } from "./journey.ts";

/** A course is published, a customer is let onto it, and finds it among their own. */
export const courses: Journey = async (host) => {
  const course = await create(host.admin, "courses.course", {
    title: "Working safely at height",
    price: 0,
  });
  await host.admin.call("record.publish", { object: "courses.course", id: course.id });
  const customer = await host.customer("learner");
  await host.admin.call("x.courses.enrol", {
    personId: customer.personId,
    courseId: course.id,
    reason: "Given with their first order",
  });
  expect(JSON.stringify(await customer.call("x.courses.myCourses"))).toContain(course.id);
};
