// Design doc § "Component Inventory":
//   EmptyHero — 48px sans heading, input zone below, 96px margin-top.

export function EmptyHero() {
  return (
    <div className="flex flex-col items-center gap-3 pt-24 text-center">
      <h1 className="font-sans text-5xl tracking-tight text-text-primary">
        What's broken?
      </h1>
      <p className="font-sans text-base text-text-secondary">
        Paste a URL. We'll tell you whose fault it is.
      </p>
    </div>
  );
}