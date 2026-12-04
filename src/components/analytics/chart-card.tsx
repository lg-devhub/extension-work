import React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface ChartCardProps {
  title: string;
  description: string;
  badgeText?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

export function ChartCard({
  title,
  description,
  badgeText,
  children,
  footer,
  className,
}: ChartCardProps) {
  return (
    <Card className={cn("p-4 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4", className)}>
      <div className="flex flex-col items-start sm:flex-row sm:justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-heading text-card-title font-bold text-text-primary">
            {title}
          </h3>
          <p className="mt-0.5 text-caption text-text-secondary">
            {description}
          </p>
        </div>
        {badgeText ? (
          <Badge variant="muted" className="shrink-0">
            {badgeText}
          </Badge>
        ) : null}
      </div>

      <div className="w-full min-w-0 flex items-center justify-center">
        {children}
      </div>

      {footer ? (
        <div className="pt-3 border-t border-border text-caption text-text-secondary">
          {footer}
        </div>
      ) : null}
    </Card>
  );
}
