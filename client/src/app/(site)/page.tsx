import type { Metadata } from "next";
import Hero from "@/components/home/hero";
import About from "@/components/home/about";
import Features from "@/components/home/features";
import Testimonials from "@/components/home/testimonials";
import FAQ from "@/components/home/faq";

export const metadata: Metadata = {
  title: "Business and family budgeting for Nepal",
  description: "Track sales, khata, and inventory for your shop, or your whole family's budget, bills, and savings goals — in one app.",
};

export default function Home() {
  return (
    <>
      <Hero />
      <About />
      <Features />
      <Testimonials />
      <FAQ />
    </>
  );
}
