"use client";

import { useRef, useState, useTransition } from "react";
import { Pencil, Trash2, Check, X } from "lucide-react";
import {
  createCategory,
  updateCategory,
  deleteCategory,
} from "@/app/actions/categories";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";

type Category = {
  id: string;
  name: string;
  isDefault: boolean;
  txCount: number; // transactions that will become Uncategorized
  hasBudget: boolean; // its budget is cascade-deleted along with it
};

export function ManageCategoriesDialog({ categories }: { categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const addFormRef = useRef<HTMLFormElement>(null);

  function startEdit(c: Category) {
    setEditingId(c.id);
    setEditName(c.name);
    setError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditName("");
  }

  function saveEdit(id: string) {
    const name = editName.trim();
    if (!name) return;
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("name", name);
      const result = await updateCategory(id, formData);
      if (result?.error) {
        setError(result.error);
        return;
      }
      cancelEdit();
    });
  }

  function remove(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await deleteCategory(id);
      if (result?.error) setError(result.error);
    });
  }

  function add(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await createCategory(formData);
      if (result?.error) {
        setError(result.error);
        return;
      }
      addFormRef.current?.reset();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Manage categories
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Manage categories</DialogTitle>
          <DialogDescription>
            Add, rename, or remove your categories. Default categories can&apos;t be changed.
          </DialogDescription>
        </DialogHeader>

        <ul className="divide-y rounded-md border">
          {categories.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 p-2">
              {editingId === c.id ? (
                <>
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    autoFocus
                    className="h-8"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") saveEdit(c.id);
                      if (e.key === "Escape") cancelEdit();
                    }}
                  />
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      disabled={pending}
                      onClick={() => saveEdit(c.id)}
                      aria-label="Save"
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={cancelEdit}
                      aria-label="Cancel"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <span className="flex items-center gap-2 text-sm">
                    {c.name}
                    {c.isDefault && (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                        default
                      </span>
                    )}
                  </span>
                  {!c.isDefault && (
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        disabled={pending}
                        onClick={() => startEdit(c)}
                        aria-label={`Edit ${c.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            aria-label={`Delete ${c.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        }
                        title={`Delete "${c.name}"?`}
                        description="This can't be undone."
                        consequences={[
                          c.txCount === 0
                            ? "No transactions use this category."
                            : `${c.txCount} transaction${c.txCount === 1 ? "" : "s"} will become Uncategorized (they are not deleted).`,
                          ...(c.hasBudget
                            ? [`Its monthly budget will be deleted too.`]
                            : []),
                        ]}
                        pending={pending}
                        onConfirm={() => remove(c.id)}
                      />
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>

        <form ref={addFormRef} action={add} className="flex items-center gap-2">
          <Input name="name" placeholder="New category" required maxLength={40} />
          <Button type="submit" disabled={pending}>
            Add
          </Button>
        </form>

        {error && <p className="text-sm text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}
