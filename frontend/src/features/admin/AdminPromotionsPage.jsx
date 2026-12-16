import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import Spinner from "../../components/ui/Spinner";
import { promotionService } from "../../api";

const emptyCampaign = {
  code: "",
  name: "",
  description: "",
  discount_type: "percent",
  discount_value: 10,
  minimum_order_amount: 0,
  minimum_items: 0,
  eligible_tiers: ["Standard", "Silver", "Premium"],
  starts_at: new Date().toISOString().slice(0, 16),
  ends_at: "",
  usage_limit: "",
  points_reward: 0,
  is_active: true,
};

export default function AdminPromotionsPage() {
  const [campaigns, setCampaigns] = useState([]);
  const [form, setForm] = useState(emptyCampaign);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setCampaigns(await promotionService.getAllCampaigns());
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not load campaigns.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    try {
      await promotionService.createCampaign({
        ...form,
        starts_at: new Date(form.starts_at).toISOString(),
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
        usage_limit: form.usage_limit === "" ? null : Number(form.usage_limit),
      });
      toast.success("Campaign created.");
      setForm(emptyCampaign);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not create campaign.");
    }
  };

  const toggle = async (campaign) => {
    try {
      await promotionService.updateCampaign(campaign.id, {
        is_active: !campaign.is_active,
      });
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update campaign.");
    }
  };

  const remove = async (campaign) => {
    if (!window.confirm(`Delete ${campaign.code}?`)) return;
    try {
      await promotionService.deleteCampaign(campaign.id);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not delete campaign.");
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <h1 className="mb-8 text-3xl font-bold">Promotional Campaigns</h1>
      <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <form onSubmit={submit} className="h-fit rounded-lg bg-white p-5 shadow-md">
          <h2 className="mb-4 text-lg font-semibold">Create campaign</h2>
          <div className="space-y-3">
            {[
              ["code", "Code", "text"],
              ["name", "Name", "text"],
              ["discount_value", "Discount value", "number"],
              ["minimum_order_amount", "Minimum order amount", "number"],
              ["minimum_items", "Minimum items", "number"],
              ["points_reward", "Points reward", "number"],
              ["usage_limit", "Usage limit", "number"],
            ].map(([field, label, type]) => (
              <label key={field} className="block text-sm">
                <span className="mb-1 block text-gray-700">{label}</span>
                <input
                  type={type}
                  value={form[field]}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, [field]: event.target.value }))
                  }
                  required={["code", "name", "discount_value"].includes(field)}
                  className="w-full rounded-md border-gray-300"
                />
              </label>
            ))}
            <label className="block text-sm">
              <span className="mb-1 block text-gray-700">Discount type</span>
              <select
                value={form.discount_type}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    discount_type: event.target.value,
                  }))
                }
                className="w-full rounded-md border-gray-300"
              >
                <option value="percent">Percent</option>
                <option value="fixed">Fixed amount</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-gray-700">Starts at</span>
              <input
                type="datetime-local"
                value={form.starts_at}
                onChange={(event) =>
                  setForm((current) => ({ ...current, starts_at: event.target.value }))
                }
                required
                className="w-full rounded-md border-gray-300"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-gray-700">Ends at</span>
              <input
                type="datetime-local"
                value={form.ends_at}
                onChange={(event) =>
                  setForm((current) => ({ ...current, ends_at: event.target.value }))
                }
                className="w-full rounded-md border-gray-300"
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    is_active: event.target.checked,
                  }))
                }
              />
              Active
            </label>
            <button className="w-full rounded-md bg-indigo-600 px-4 py-2 text-white">
              Create campaign
            </button>
          </div>
        </form>

        <div className="overflow-x-auto rounded-lg bg-white shadow-md">
          {loading ? (
            <div className="p-8"><Spinner /></div>
          ) : (
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {["Code", "Name", "Discount", "Used", "Status", "Actions"].map((heading) => (
                    <th key={heading} className="px-4 py-3 text-left text-xs uppercase text-gray-600">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {campaigns.map((campaign) => (
                  <tr key={campaign.id}>
                    <td className="px-4 py-3 font-semibold">{campaign.code}</td>
                    <td className="px-4 py-3">{campaign.name}</td>
                    <td className="px-4 py-3">
                      {campaign.discount_type === "percent"
                        ? `${campaign.discount_value}%`
                        : `$${campaign.discount_value.toFixed(2)}`}
                    </td>
                    <td className="px-4 py-3">
                      {campaign.used_count}/{campaign.usage_limit || "∞"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={campaign.is_active ? "text-green-700" : "text-gray-500"}>
                        {campaign.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 space-x-3">
                      <button onClick={() => toggle(campaign)} className="text-indigo-600">
                        {campaign.is_active ? "Deactivate" : "Activate"}
                      </button>
                      <button onClick={() => remove(campaign)} className="text-red-600">
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
