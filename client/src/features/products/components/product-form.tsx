"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useRouter } from "next/navigation";
import { RefreshCw, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import MoneyInput from "@/components/ui/money-input";
import QuantityInput from "@/components/ui/quantity-input";
import FileInput from "@/components/ui/file-input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { useUnsavedChangesGuard } from "@/lib/guarded-navigation";
import { getErrorCode, applyFieldErrors, getErrorMessage } from "@/api/errors";
import { formatMoney } from "@/utils/format";
import { ProductStatus } from "@/api/generated/models/productStatus";
import type { Product } from "@/api/generated/models/product";
import type { Category } from "@/api/generated/models/category";

export const UNIT_OPTIONS = [
  "piece",
  "packet",
  "bottle",
  "sack",
  "tin",
  "jar",
  "carton",
  "dozen",
  "kg",
  "liter",
  "box",
] as const;

function generateSku(name: string): string {
  const letters = name.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 3) || "PRD";
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `SKU-${letters}-${suffix}`;
}

const schema = z.object({
  name: z.string().trim().min(1, "Enter a product name."),
  brand: z.string().trim(),
  unit: z.string().min(1, "Select a unit."),
  categoryId: z.string().nullable(),
  description: z.string().trim(),
  sku: z.string().trim().min(1, "Enter or generate a SKU."),
  barcode: z.string().trim(),
  purchasePrice: z.number({ error: "Enter a purchase price." }).min(0, "Must be 0 or more."),
  sellingPrice: z.number({ error: "Enter a selling price." }).min(0, "Must be 0 or more."),
  taxRate: z.number().min(0).max(100),
  currentStock: z.number().int().min(0),
  minStock: z.number().int().min(0),
  status: z.enum(ProductStatus),
});

export type ProductFormValues = z.infer<typeof schema>;

function defaultsFor(product?: Product): ProductFormValues {
  if (!product) {
    return {
      name: "",
      brand: "",
      unit: "piece",
      categoryId: null,
      description: "",
      sku: generateSku(""),
      barcode: "",
      purchasePrice: 0,
      sellingPrice: 0,
      taxRate: 13,
      currentStock: 0,
      minStock: 5,
      status: ProductStatus.ACTIVE,
    };
  }
  return {
    name: product.name,
    brand: product.brand,
    unit: product.unit,
    categoryId: product.categoryId,
    description: product.description,
    sku: product.sku,
    barcode: product.barcode,
    purchasePrice: product.purchasePrice,
    sellingPrice: product.sellingPrice,
    taxRate: product.taxRate,
    currentStock: product.currentStock,
    minStock: product.minStock,
    status: product.status,
  };
}

export default function ProductForm({
  mode,
  product,
  categories,
  onSubmit,
  isSubmitting,
}: {
  mode: "create" | "edit";
  product?: Product;
  categories: Category[];
  onSubmit: (values: ProductFormValues) => Promise<void>;
  isSubmitting: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const form = useForm<ProductFormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaultsFor(product),
  });

  useUnsavedChangesGuard(form.formState.isDirty);

  const purchasePrice = form.watch("purchasePrice");
  const sellingPrice = form.watch("sellingPrice");
  const marginAmount = sellingPrice - purchasePrice;
  const marginPercent = sellingPrice > 0 ? Math.round((marginAmount / sellingPrice) * 100) : 0;

  async function handleSubmit(values: ProductFormValues) {
    try {
      await onSubmit(values);
    } catch (err) {
      const code = getErrorCode(err);
      if (code === "PLAN_LIMIT_REACHED") return; // handled globally (UpgradeDialog)
      const handledFields = applyFieldErrors(err, form.setError);
      if (!handledFields) {
        toast({ title: getErrorMessage(err), variant: "error" });
      } else if (form.getFieldState("sku").error) {
        form.setValue("sku", generateSku(form.getValues("name")), { shouldDirty: true });
        toast({
          title: "That SKU was taken",
          description: "Generated a new one — review and save again.",
          variant: "warning",
        });
      }
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="flex flex-col gap-8">
        {/* Basic */}
        <section className="flex flex-col gap-4">
          <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">Basic</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Product name</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      onBlur={(e) => {
                        field.onBlur();
                        if (mode === "create" && !form.getFieldState("sku").isDirty) {
                          form.setValue("sku", generateSku(e.target.value));
                        }
                      }}
                      placeholder="Mustard Oil (5L)"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="brand"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Brand</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Priya" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="unit"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Unit</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {UNIT_OPTIONS.map((u) => (
                        <SelectItem key={u} value={u}>
                          {u}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="categoryId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Category</FormLabel>
                  <Select
                    value={field.value ?? "none"}
                    onValueChange={(v) => field.onChange(v === "none" ? null : v)}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="No category" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">No category</SelectItem>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea {...field} rows={3} placeholder="Optional notes about this product" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </section>

        {/* Identification */}
        <section className="flex flex-col gap-4">
          <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">Identification</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="sku"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>SKU</FormLabel>
                  <div className="flex gap-2">
                    <FormControl>
                      <Input {...field} className="font-mono" />
                    </FormControl>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Generate new SKU"
                      onClick={() => form.setValue("sku", generateSku(form.getValues("name")), { shouldDirty: true })}
                    >
                      <RefreshCw size={14} />
                    </Button>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="barcode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Barcode</FormLabel>
                  <div className="flex gap-2">
                    <FormControl>
                      <Input
                        {...field}
                        id="barcode-input"
                        aria-label="Barcode"
                        placeholder="Scan or type barcode"
                      />
                    </FormControl>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Scan barcode"
                      onClick={() => {
                        const el = document.getElementById("barcode-input") as HTMLInputElement | null;
                        el?.focus();
                        el?.select();
                        toast({
                          title: "Ready to scan",
                          description: "Point a USB/Bluetooth barcode scanner at the field and scan — it types like a keyboard.",
                          variant: "info",
                        });
                      }}
                    >
                      <ScanLine size={14} />
                    </Button>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </section>

        {/* Pricing */}
        <section className="flex flex-col gap-4">
          <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">Pricing</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField
              control={form.control}
              name="purchasePrice"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Purchase price</FormLabel>
                  <FormControl>
                    <MoneyInput value={field.value} onChange={(v) => field.onChange(v ?? 0)} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="sellingPrice"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Selling price</FormLabel>
                  <FormControl>
                    <MoneyInput value={field.value} onChange={(v) => field.onChange(v ?? 0)} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="taxRate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tax rate (%)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      value={field.value}
                      onChange={(e) => field.onChange(Number(e.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <div className="rounded-lg border border-border bg-pale-blue-grey/50 px-4 py-3 text-sm dark:border-dark-border dark:bg-dark-surface-2">
            Margin: <span className="font-semibold">{formatMoney(marginAmount)}</span>{" "}
            <span className={marginPercent >= 0 ? "text-emerald-800 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}>
              ({marginPercent}%)
            </span>
          </div>
        </section>

        {/* Stock */}
        <section className="flex flex-col gap-4">
          <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">Stock</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="currentStock"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{mode === "create" ? "Opening stock" : "Current stock"}</FormLabel>
                  <FormControl>
                    {mode === "create" ? (
                      <QuantityInput value={field.value} onChange={field.onChange} min={0} />
                    ) : (
                      <div className="flex h-9 items-center gap-2 text-sm">
                        <span className="font-semibold tabular-nums">{field.value}</span>
                        <span className="text-xs text-muted-foreground dark:text-dark-muted">
                          — use Stock in / Stock out / Adjustment from the product page to change this
                        </span>
                      </div>
                    )}
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="minStock"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reorder threshold (minimum stock)</FormLabel>
                  <FormControl>
                    <QuantityInput value={field.value} onChange={field.onChange} min={0} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </section>

        {/* Status */}
        <section className="flex flex-col gap-4">
          <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">Status</h2>
          <FormField
            control={form.control}
            name="status"
            render={({ field }) => (
              <FormItem className="max-w-xs">
                <FormLabel>Status</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value={ProductStatus.ACTIVE}>Active</SelectItem>
                    <SelectItem value={ProductStatus.INACTIVE}>Inactive</SelectItem>
                    <SelectItem value={ProductStatus.DISCONTINUED}>Discontinued</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </section>

        {/* Images */}
        <section className="flex flex-col gap-4">
          <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">Images</h2>
          <FileInput accept="image/*" multiple />
        </section>

        <div className="flex items-center gap-3 border-t border-border pt-5 dark:border-dark-border">
          <Button type="submit" loading={isSubmitting}>
            {mode === "create" ? "Create product" : "Save changes"}
          </Button>
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
