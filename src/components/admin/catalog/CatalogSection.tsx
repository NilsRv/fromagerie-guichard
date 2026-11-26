import type { ReactNode } from "react";
import { MealHelp } from "../../MealHelp";

export function CatalogSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="catalog-section-intro">
      <div className="catalog-section-heading">
        <h4>{title}</h4>
        <MealHelp label={`Aide : ${title}`}>{children}</MealHelp>
      </div>
    </div>
  );
}
