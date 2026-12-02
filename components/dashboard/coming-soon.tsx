import { BentoCard } from "./bento-card";

export function ComingSoon({
  title,
  phase,
  description,
}: {
  title: string;
  phase: string;
  description: string;
}) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
      <BentoCard className="items-start">
        <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-medium text-primary">{phase}</span>
        <p className="max-w-prose text-muted-foreground">{description}</p>
      </BentoCard>
    </div>
  );
}
