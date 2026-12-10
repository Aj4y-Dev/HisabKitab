"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { FolderTree, Pencil, PlusCircle, Trash2 } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import TreeView, { type TreeNode } from "@/components/ui/tree-view";
import EmptyState from "@/components/ui/empty-state";
import ErrorState from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import SuspendedGuard from "@/components/ui/suspended-guard";
import { useToast } from "@/components/ui/toast";
import { usePermissions } from "@/features/permissions/use-permissions";
import {
  useCategoriesList,
  useCreateCategory,
  useUpdateCategory,
  useDeleteCategory,
  useInvalidateCategories,
} from "@/features/categories/hooks";
import { useProductsList } from "@/features/products/hooks";
import { getErrorMessage } from "@/api/errors";
import { customInstance } from "@/api/axios-instance";
import type { Category } from "@/api/generated/models/category";

const STARTER_CATEGORIES = ["Groceries", "Beverages", "Snacks", "Personal care", "Household"];

function buildTree(categories: Category[], counts: Map<string, number>): TreeNode[] {
  const byParent = new Map<string | null, Category[]>();
  for (const c of categories) {
    const key = c.parentId;
    byParent.set(key, [...(byParent.get(key) ?? []), c]);
  }
  function build(parentId: string | null): TreeNode[] {
    return (byParent.get(parentId) ?? []).map((c) => ({
      id: c.id,
      label: `${c.name} (${counts.get(c.id) ?? 0})`,
      children: build(c.id),
    }));
  }
  return build(null);
}

function flatten(categories: Category[]): TreeNode[] {
  return categories.map((c) => ({ id: c.id, label: c.name }));
}

function descendantIds(categories: Category[], id: string): Set<string> {
  const result = new Set<string>();
  let frontier = [id];
  while (frontier.length) {
    const next = categories.filter((c) => c.parentId && frontier.includes(c.parentId));
    for (const n of next) result.add(n.id);
    frontier = next.map((n) => n.id);
  }
  return result;
}

export default function CategoriesPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const { toast } = useToast();
  const { can } = usePermissions(businessId);
  const canCreate = can("categories", "create");
  const canEdit = can("categories", "edit");
  const canDelete = can("categories", "delete");

  const { data: categoriesRes, isLoading, isError, refetch } = useCategoriesList(businessId);
  const { data: productsRes } = useProductsList(businessId, { limit: 1000 });
  const invalidateCategories = useInvalidateCategories(businessId);
  const createCategory = useCreateCategory(businessId);
  const updateCategory = useUpdateCategory(businessId);
  const deleteCategory = useDeleteCategory(businessId);

  const categories = useMemo(() => categoriesRes?.data ?? [], [categoriesRes]);
  const products = useMemo(() => productsRes?.data ?? [], [productsRes]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of products) {
      if (p.categoryId) m.set(p.categoryId, (m.get(p.categoryId) ?? 0) + 1);
    }
    return m;
  }, [products]);

  const tree = useMemo(() => buildTree(categories, counts), [categories, counts]);
  const flatNodes = useMemo(() => flatten(categories), [categories]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTarget, setEditorTarget] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState<string>("none");
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [reassignTo, setReassignTo] = useState<string>("none");

  function openCreate(defaultParentId?: string) {
    setEditorTarget(null);
    setName("");
    setParentId(defaultParentId ?? "none");
    setEditorOpen(true);
  }

  function openEdit(category: Category) {
    setEditorTarget(category);
    setName(category.name);
    setParentId(category.parentId ?? "none");
    setEditorOpen(true);
  }

  async function saveCategory() {
    if (!name.trim()) {
      toast({ title: "Enter a category name", variant: "error" });
      return;
    }
    try {
      if (editorTarget) {
        await updateCategory.mutateAsync({
          id: editorTarget.id,
          data: { name, parentId: parentId === "none" ? null : parentId },
        });
        toast({ title: "Category updated", variant: "success" });
      } else {
        await createCategory.mutateAsync({ name, parentId: parentId === "none" ? null : parentId });
        toast({ title: "Category created", variant: "success" });
      }
      invalidateCategories();
      setEditorOpen(false);
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't save category"), variant: "error" });
    }
  }

  async function handleMove(node: TreeNode, targetId: string) {
    try {
      await updateCategory.mutateAsync({ id: node.id, data: { parentId: targetId === "none" ? null : targetId } });
      invalidateCategories();
      toast({ title: `Moved "${node.label}"`, variant: "success" });
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't move category"), variant: "error" });
    }
  }

  const deleteTargetChildren = deleteTarget ? categories.filter((c) => c.parentId === deleteTarget.id) : [];
  const deleteTargetProductCount = deleteTarget ? (counts.get(deleteTarget.id) ?? 0) : 0;
  const needsReassignment = deleteTargetChildren.length > 0 || deleteTargetProductCount > 0;

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      const target = reassignTo === "none" ? null : reassignTo;
      await Promise.all([
        ...products
          .filter((p) => p.categoryId === deleteTarget.id)
          .map((p) =>
            customInstance({ url: `/businesses/${businessId}/products/${p.id}`, method: "PATCH", data: { categoryId: target } }),
          ),
        ...deleteTargetChildren.map((c) => updateCategory.mutateAsync({ id: c.id, data: { parentId: target } })),
      ]);
      await deleteCategory.mutateAsync(deleteTarget.id);
      invalidateCategories();
      toast({ title: "Category deleted", variant: "success" });
      setDeleteTarget(null);
      setReassignTo("none");
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't delete category"), variant: "error" });
    }
  }

  async function addStarter(categoryName: string) {
    try {
      await createCategory.mutateAsync({ name: categoryName, parentId: null });
      invalidateCategories();
    } catch {
      toast({ title: `Couldn't add "${categoryName}"`, variant: "error" });
    }
  }

  const excludedForParent = editorTarget ? descendantIds(categories, editorTarget.id) : new Set<string>();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Categories" description="Organize your products into categories and subcategories.">
        {canCreate && (
          <SuspendedGuard>
            <Button onClick={() => openCreate()}>
              <PlusCircle size={16} />
              New category
            </Button>
          </SuspendedGuard>
        )}
      </PageHeader>

      {isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full max-w-md" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : categories.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-border py-16 dark:border-dark-border">
          <EmptyState icon={FolderTree} title="No categories yet" description="Create categories to organize your products, or start from these suggestions." />
          {canCreate && (
            <div className="flex flex-wrap justify-center gap-2">
              {STARTER_CATEGORIES.map((s) => (
                <Button key={s} variant="outline" size="sm" onClick={() => addStarter(s)}>
                  <PlusCircle size={13} />
                  {s}
                </Button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-border p-4 dark:border-dark-border">
          <TreeView
            nodes={tree}
            selectedId={selectedId}
            onSelect={(n) => setSelectedId(n.id)}
            moveTargets={canEdit ? [{ id: "none", label: "Top level" }, ...flatNodes] : undefined}
            onMove={canEdit ? handleMove : undefined}
            defaultExpandedIds={categories.map((c) => c.id)}
          />
          {selectedId && (
            <div className="mt-4 flex items-center gap-2 border-t border-border pt-4 dark:border-dark-border">
              {canCreate && (
                <Button variant="outline" size="sm" onClick={() => openCreate(selectedId)}>
                  <PlusCircle size={13} />
                  Add subcategory
                </Button>
              )}
              {canEdit && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const cat = categories.find((c) => c.id === selectedId);
                    if (cat) openEdit(cat);
                  }}
                >
                  <Pencil size={13} />
                  Rename / move
                </Button>
              )}
              {canDelete && (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    const cat = categories.find((c) => c.id === selectedId);
                    if (cat) setDeleteTarget(cat);
                  }}
                >
                  <Trash2 size={13} />
                  Delete
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editorTarget ? "Rename / move category" : "New category"}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Dairy products" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Parent category</Label>
              <Select value={parentId} onValueChange={setParentId}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Top level</SelectItem>
                  {categories
                    .filter((c) => c.id !== editorTarget?.id && !excludedForParent.has(c.id))
                    .map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditorOpen(false)}>Cancel</Button>
            <Button onClick={saveCategory} loading={createCategory.isPending || updateCategory.isPending}>
              {editorTarget ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete &quot;{deleteTarget?.name}&quot;?</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4 text-sm">
            {needsReassignment ? (
              <>
                <p className="text-muted-foreground dark:text-dark-muted">
                  This category has {deleteTargetProductCount} product{deleteTargetProductCount === 1 ? "" : "s"}
                  {deleteTargetChildren.length > 0 ? ` and ${deleteTargetChildren.length} subcategor${deleteTargetChildren.length === 1 ? "y" : "ies"}` : ""}.
                  Choose where they should go:
                </p>
                <Select value={reassignTo} onValueChange={setReassignTo}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No category / top level</SelectItem>
                    {categories
                      .filter((c) => c.id !== deleteTarget?.id)
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </>
            ) : (
              <p className="text-muted-foreground dark:text-dark-muted">This category has no products or subcategories — it will be removed.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete} loading={deleteCategory.isPending}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
