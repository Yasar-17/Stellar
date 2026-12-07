import React, { useMemo } from "react";
import { Scale } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/ui/card";
import { Tag } from "@/ui/tag";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/ui/table";
import { useSMEFlow } from "./SMEFlowContext";
import { computeQueueCalibrationSummary } from "./calibrationAgreement";

const kappaTagVariant = (kappa: number | null): "green" | "blue" | "yellow" | "red" | "gray" => {
  if (kappa === null) return "gray";
  if (kappa >= 0.61) return "green";
  if (kappa >= 0.41) return "blue";
  if (kappa >= 0.21) return "yellow";
  return "red";
};

const CalibrationAgreementCard: React.FC = () => {
  const { queueItems } = useSMEFlow();

  const summary = useMemo(() => computeQueueCalibrationSummary(queueItems), [queueItems]);

  return (
    <Card className="border-border bg-background text-left">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="comet-body-accented flex items-center gap-2">
            <Scale className="size-4 text-primary" />
            Human vs. LLM-as-a-Judge Calibration
          </CardTitle>
          <Tag size="sm" variant={kappaTagVariant(summary.overallKappa)}>
            {summary.interpretation}
          </Tag>
        </div>
        <CardDescription>
          Inter-annotator reliability comparing human SME ratings (`ui`) against automated judge
          scores (`online_scoring` / `sdk`) across shared queue items.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-md border border-border bg-soft-background p-3">
            <div className="comet-body-xs text-muted-slate">Cohen&apos;s Kappa (κ)</div>
            <div className="comet-title-s mt-1 font-mono text-foreground">
              {summary.overallKappa !== null ? summary.overallKappa.toFixed(3) : "—"}
            </div>
          </div>
          <div className="rounded-md border border-border bg-soft-background p-3">
            <div className="comet-body-xs text-muted-slate">% Agreement</div>
            <div className="comet-title-s mt-1 font-mono text-foreground">
              {summary.overallAgreementPct !== null
                ? `${summary.overallAgreementPct.toFixed(1)}%`
                : "—"}
            </div>
          </div>
          <div className="rounded-md border border-border bg-soft-background p-3">
            <div className="comet-body-xs text-muted-slate">Pearson r</div>
            <div className="comet-title-s mt-1 font-mono text-foreground">
              {summary.overallPearsonR !== null ? summary.overallPearsonR.toFixed(3) : "—"}
            </div>
          </div>
          <div className="rounded-md border border-border bg-soft-background p-3">
            <div className="comet-body-xs text-muted-slate">Paired Scores</div>
            <div className="comet-title-s mt-1 font-mono text-foreground">
              {summary.totalPairedItems}
            </div>
          </div>
        </div>

        {summary.metrics.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Metric</TableHead>
                <TableHead className="text-right">Pairs</TableHead>
                <TableHead className="text-right">Cohen&apos;s κ</TableHead>
                <TableHead className="text-right">% Agree</TableHead>
                <TableHead className="text-right">Human Mean</TableHead>
                <TableHead className="text-right">Judge Mean</TableHead>
                <TableHead className="text-right">MAE</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summary.metrics.map((metric) => (
                <TableRow key={metric.metricName}>
                  <TableCell className="font-medium text-foreground">{metric.metricName}</TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {metric.pairedCount}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    <Tag size="sm" variant={kappaTagVariant(metric.kappa)}>
                      {metric.kappa.toFixed(3)}
                    </Tag>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {metric.percentAgreement.toFixed(1)}%
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {metric.meanHuman.toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {metric.meanJudge.toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {metric.meanAbsDiff.toFixed(3)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="comet-body-xs text-muted-slate">
            Annotate queue items that already carry automated judge or SDK scores with the same
            metric name to compute Cohen&apos;s κ and judge alignment.
          </p>
        )}
      </CardContent>
    </Card>
  );
};

export default CalibrationAgreementCard;
