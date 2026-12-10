"use client";

import { useParams, useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import PageHeader from "@/components/ui/page-header";
import ProductForm, { type ProductFormValues } from "@/features/products/components/product-form";
import { useCategoriesList } from "@/features/categories/hooks";
import { useInvalidateProducts } from "@/features/products/hooks";
import { useToast } from "@/components/ui/toast";
import { customInstance } from "@/api/axios-instance";
import type { Product } from "@/api/generated/models/product";

export default function NewProductPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { data: categoriesRes } = useCategoriesList(businessId);
  const invalidateProducts = useInvalidateProducts(businessId);

  // A plain useMutation (not a generated hook, since this needs the full
  // form payload) so a PLAN_LIMIT_REACHED error still flows through
  // MutationCache.onError into the global UpgradeDialog (see query-provider.tsx) —
  // a bare customInstance() call here would bypass that.
  const createProduct = useMutation({
    mutationFn: (values: ProductFormValues) =>
      customInstance<Product>({ url: `/businesses/${businessId}/products`, method: "POST", data: values }),
  });

  async function handleSubmit(values: ProductFormValues) {
    const product = await createProduct.mutateAsync(values);
    invalidateProducts();
    toast({ title: "Product created", variant: "success" });
    router.push(`/dashboard/b/${businessId}/products/${product.id}`);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="New product" description="Add a product to your catalog." />
      <div className="max-w-3xl">
        <ProductForm
          mode="create"
          categories={categoriesRes?.data ?? []}
          onSubmit={handleSubmit}
          isSubmitting={createProduct.isPending}
        />
      </div>
    </div>
  );
}
