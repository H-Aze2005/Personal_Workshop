import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";

export function SummaryCards({ income, expenses }: { income: number; expenses: number }) {
  const net = income - expenses;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-muted-foreground">Income (month)</CardTitle>
        </CardHeader>
        <CardContent className="text-2xl font-semibold text-green-600">
          {formatCurrency(income)}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-muted-foreground">Expenses (month)</CardTitle>
        </CardHeader>
        <CardContent className="text-2xl font-semibold text-red-600">
          {formatCurrency(expenses)}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-muted-foreground">Net</CardTitle>
        </CardHeader>
        <CardContent
          className={`text-2xl font-semibold ${net >= 0 ? "text-green-600" : "text-red-600"}`}
        >
          {formatCurrency(net)}
        </CardContent>
      </Card>
    </div>
  );
}
