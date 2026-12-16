import React, { useEffect, useState } from "react";
import Hero from "./Hero";
import FeaturedGrid from "../../features/products/components/FeaturedGrid";
import Newsletter from "../../features/newsletter/Newsletter";
import { promotionService } from "../../api";

export default function HomePage() {
  const [campaigns, setCampaigns] = useState([]);
  useEffect(() => {
    let active = true;
    promotionService
      .getActiveCampaigns()
      .then((items) => {
        if (active) setCampaigns(items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return (
    <>
      <Hero />

      {campaigns.length > 0 && (
        <section className="bg-indigo-700 text-white">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-semibold">Active promotions</p>
            <div className="flex flex-wrap gap-2">
              {campaigns.map((campaign) => (
                <span
                  key={campaign.id}
                  className="rounded-full bg-white/15 px-3 py-1 text-sm"
                >
                  {campaign.code} — {campaign.name}
                </span>
              ))}
            </div>
          </div>
        </section>
      )}

      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Featured products */}
        <section className="py-12">
          <h2 className="text-2xl font-bold mb-2">Featured products</h2>
          <p className="text-gray-600 mb-8">
            Hand-picked for performance, quality and value.
          </p>
          <FeaturedGrid />
        </section>

        {/* Why shop */}
        <section className="py-12">
          <h2 className="text-2xl font-bold mb-6">Why shop with us</h2>
          <div className="grid gap-6 md:grid-cols-3">
            <article className="bg-white rounded-xl shadow-sm p-6">
              <h3 className="font-semibold mb-2">Quality first</h3>
              <p className="text-gray-600">
                We curate components and devices from trusted manufacturers with
                thorough QA.
              </p>
            </article>
            <article className="bg-white rounded-xl shadow-sm p-6">
              <h3 className="font-semibold mb-2">Fast shipping</h3>
              <p className="text-gray-600">
                Multiple shipping options and real-time tracking for peace of
                mind.
              </p>
            </article>
            <article className="bg-white rounded-xl shadow-sm p-6">
              <h3 className="font-semibold mb-2">Support & warranty</h3>
              <p className="text-gray-600">
                Customer-first support plus manufacturer warranties on supported
                products.
              </p>
            </article>
          </div>
        </section>
      </div>

      <Newsletter />
    </>
  );
}
