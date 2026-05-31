import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";

export function SummaryCards({
  income,
  expenses,
  displayCurrency,
}: {
  income: number;
  expenses: number;
  displayCurrency: string;
}) {
  const net = income - expenses;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-muted-foreground">Income (month)</CardTitle>
        </CardHeader>
        <CardContent className="text-2xl font-semibold text-green-600">
          {formatCurrency(income, displayCurrency)}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-muted-foreground">Expenses (month)</CardTitle>
        </CardHeader>
        <CardContent className="text-2xl font-semibold text-red-600">
          {formatCurrency(expenses, displayCurrency)}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-muted-foreground">Net</CardTitle>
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
