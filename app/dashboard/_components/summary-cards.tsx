import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";

export function SummaryCards({
  income,
  expenses,
  displayCurrency,
  periodLabel,
}: {
  income: number;
  expenses: number;
  displayCurrency: string;
  periodLabel: string;
}) {
  const net = income - expenses;
  const sub = periodLabel.toLowerCase();
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-muted-foreground">Income · {sub}</CardTitle>
        </CardHeader>
        <CardContent className="text-2xl font-semibold text-green-600">
          {formatCurrency(income, displayCurrency)}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-muted-foreground">Expenses · {sub}</CardTitle>
        </CardHeader>
        <CardContent className="text-2xl font-semibold text-red-600">
          {formatCurrency(expenses, displayCurrency)}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-muted-foreground">Net · {sub}</CardTitle>
        </CardHeader>
        <CardContent
          className={`text-2xl font-semibold ${net >= 0 ? "text-green-600" : "text-red-600"}`}
        >
          {formatCurrency(net, displayCurrency)}
        </CardContent>
      </Card>
    </div>
  );
}
