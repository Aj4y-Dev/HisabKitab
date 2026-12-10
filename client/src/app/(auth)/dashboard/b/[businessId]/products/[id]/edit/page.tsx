"use client";

import { useParams, useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import PageHeader from "@/components/ui/page-header";
import ErrorState from "@/components/ui/error-state";
import FormSkeleton from "@/components/ui/skeleton-form";
import ProductForm, { type ProductFormValues } from "@/features/products/components/product-form";
import { useCategoriesList } from "@/features/categories/hooks";
import { useProduct, useInvalidateProducts } from "@/features/products/hooks";
import { useToast } from "@/components/ui/toast";
import { customInstance } from "@/api/axios-instance";
import type { Product } from "@/api/generated/models/product";

export default function EditProductPage() {
  const { businessId, id } = useParams<{ businessId: string; id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { data: product, isLoading, isError, refetch } = useProduct(businessId, id);
  const { data: categoriesRes } = useCategoriesList(businessId);
  const invalidateProducts = useInvalidateProducts(businessId);

  const updateProduct = useMutation({
    mutationFn: (values: ProductFormValues) =>
      customInstance<Product>({ url: `/businesses/${businessId}/products/${id}`, method: "PATCH", data: values }),
  });

  async function handleSubmit(values: ProductFormValues) {
    await updateProduct.mutateAsync(values);
    invalidateProducts();
    toast({ title: "Product updated", variant: "success" });
    router.push(`/dashboard/b/${businessId}/products/${id}`);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Edit product" description="Update this product's details." />
      <div className="max-w-3xl">
        {isLoading ? (
          <FormSkeleton fields={8} />
        ) : isError || !product ? (
          <ErrorState title="Couldn't load this product" onRetry={() => refetch()} />
        ) : (
          <ProductForm
            mode="edit"
            product={product}
            categories={categoriesRes?.data ?? []}
            onSubmit={handleSubmit}
            isSubmitting={updateProduct.isPending}
          />
        )}
      </div>
    </div>
  );
}
