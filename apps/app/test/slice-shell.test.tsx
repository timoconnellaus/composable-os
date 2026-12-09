// The slice shell's parts and a site's headers (stage 95 step 4): what each draws from what it is
// given. A link says which slice is current, shows its dot and its count only when told to; the
// top bar, the sidebar and the shell draw a place only for what the caller gives.
import { SiteHeader, SiteHeaderPhone } from "@composable-os/ui/components/site-header";
import {
  SliceLink,
  SliceLinks,
  SliceShell,
  SliceSidebar,
  TopBar,
} from "@composable-os/ui/components/slice-shell";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

describe("a slice's link", () => {
  it("is underlined and bold only when it is the current slice", () => {
    const current = renderToStaticMarkup(<SliceLink label="Jobs" current />);
    const other = renderToStaticMarkup(<SliceLink label="Stock" />);
    expect(current).toContain("border-slice-current");
    expect(current).toContain("font-semibold");
    expect(other).toContain("border-transparent");
    expect(other).not.toContain("font-semibold");
  });

  it("shows its dot and its count only when told to", () => {
    const plain = renderToStaticMarkup(<SliceLink label="Team" />);
    expect(plain).not.toContain("bg-attention");
    expect(plain).not.toContain('data-slot="badge"');
    const busy = renderToStaticMarkup(<SliceLink label="Today" waiting hasBadge count={2} />);
    expect(busy).toContain("bg-attention");
    expect(busy).toMatch(/data-slot="badge"[^>]*>2</);
  });

  it("is a phone's height on a phone", () => {
    expect(renderToStaticMarkup(<SliceLink label="Jobs" />)).toContain("h-14");
    expect(renderToStaticMarkup(<SliceLink label="Jobs" size="phone" />)).toContain("h-11");
  });
});

describe("the top bar", () => {
  it("draws the business's name, and a place only for what it is given", () => {
    const bare = renderToStaticMarkup(<TopBar businessName="Marsh Plumbing" />);
    expect(bare).toContain("Marsh Plumbing");
    expect(bare).not.toContain("w-64");
    const full = renderToStaticMarkup(
      <TopBar
        businessName="Marsh Plumbing"
        links={<SliceLinks links={<SliceLink label="Jobs" current />} />}
        search={<button type="button">Search</button>}
        userMenu={<button type="button">Sam</button>}
      />,
    );
    expect(full).toContain("Jobs");
    expect(full).toContain("Search");
    expect(full).toContain("Sam");
  });

  it("keeps the slices, search and the user menu off a phone's bar", () => {
    const html = renderToStaticMarkup(
      <TopBar
        businessName="Marsh Plumbing"
        search={<i id="search" />}
        userMenu={<i id="user" />}
        notificationBell={<i id="bell" />}
      />,
    );
    expect(html).toMatch(/max-md:hidden"><i id="search">/);
    expect(html).toMatch(/max-md:hidden"><i id="user">/);
    expect(html).not.toMatch(/max-md:hidden"><i id="bell">/);
  });
});

describe("the sidebar", () => {
  it("draws the open slice's menu over the places across the business", () => {
    const html = renderToStaticMarkup(
      <SliceSidebar
        acrossLabel="Across the business"
        menu={<a href="/jobs">Work orders</a>}
        across={<a href="/people">People</a>}
      />,
    );
    expect(html.indexOf("Work orders")).toBeGreaterThan(-1);
    expect(html.indexOf("Work orders")).toBeLessThan(html.indexOf("Across the business"));
    expect(html.indexOf("Across the business")).toBeLessThan(html.indexOf("People"));
  });

  it("leaves the menu and its line out for a slice with none", () => {
    const html = renderToStaticMarkup(
      <SliceSidebar
        hasMenu={false}
        acrossLabel="Across the business"
        menu={<a href="/jobs">Work orders</a>}
      />,
    );
    expect(html).not.toContain("Work orders");
    expect(html).not.toContain('data-slot="sidebar-separator"');
    expect(html).toContain("Across the business");
  });
});

describe("the shell", () => {
  it("holds the page, with the bars and tabs it is given", () => {
    const bare = renderToStaticMarkup(<SliceShell page={<main>Page</main>} />);
    expect(bare).toContain("<main>Page</main>");
    expect(bare).not.toContain("w-64");
    const full = renderToStaticMarkup(
      <SliceShell
        topBar={<header>Top</header>}
        sliceLinks={<nav>Slices</nav>}
        sliceSidebar={<aside>Side</aside>}
        placeTabs={<nav>Tabs</nav>}
        page={<main>Page</main>}
      />,
    );
    for (const part of ["Top", "Slices", "Side", "Tabs", "Page"]) expect(full).toContain(part);
    // The slices' own row is a phone's; the sidebar is a desktop's.
    expect(full).toMatch(/md:hidden"><nav>Slices/);
    expect(full).toMatch(/max-md:hidden"><aside>Side/);
  });

  it("takes the window's height from the app", () => {
    const html = renderToStaticMarkup(<SliceShell className="md:h-dvh max-md:h-dvh" page={null} />);
    expect(html).toContain("md:h-dvh");
    expect(html).not.toContain("md:h-200");
  });
});

describe("a site's header", () => {
  it("marks the current link, and none when the page is none of them", () => {
    const at = (current: "link1" | "link2" | "none") =>
      renderToStaticMarkup(
        <SiteHeader
          current={current}
          name="Studio"
          link1="Classes"
          link2="Prices"
          link3="Contact"
        />,
      );
    expect(at("link1")).toMatch(/font-semibold text-topbar-foreground">Classes/);
    expect(at("link2")).toMatch(/font-semibold text-topbar-foreground">Prices/);
    expect(at("link2")).toMatch(/font-medium text-topbar-muted-foreground">Classes/);
    expect(at("none")).not.toMatch(/font-semibold text-topbar-foreground">(Classes|Prices)/);
  });

  it("on a phone draws the name, the menu and the action it is given", () => {
    const html = renderToStaticMarkup(
      <SiteHeaderPhone
        name="Studio"
        menu={<button type="button">Menu</button>}
        action={<a href="/me">My bookings</a>}
      />,
    );
    expect(html).toContain("Studio");
    expect(html.indexOf("Menu")).toBeLessThan(html.indexOf("My bookings"));
  });
});
