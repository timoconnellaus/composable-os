// The sample data of the link a phone's calendar follows (stage 142), in both accounts: none yet, one
// just made (a made-up address), and one already going.
const press = () => {};
const drawn = {
  url: null,
  active: false,
  said: null,
  problem: false,
  making: false,
  turningOff: false,
  onMake: press,
  onTurnOff: press,
  onOpen: press,
  onShare: press,
  onCopy: press,
};

export const fixture = {
  none: drawn,
  made: { ...drawn, active: true, url: "https://admin.example.com/calendar/made-up-link-7Kq2.ics" },
  on: { ...drawn, active: true },
  failed: { ...drawn, problem: true },
};
