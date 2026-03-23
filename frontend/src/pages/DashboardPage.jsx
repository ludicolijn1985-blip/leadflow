import { useEffect, useMemo, useState } from "react";
import DashboardLayout from "../layouts/DashboardLayout";
import { api, clearSession } from "../api";

export default function DashboardPage() {
  const [user, setUser] = useState(null);
  const [leads, setLeads] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [leadForm, setLeadForm] = useState({ name: "", email: "", status: "NEW" });
  const [campaignForm, setCampaignForm] = useState({ name: "", subject: "", body: "" });
  const [csvFile, setCsvFile] = useState(null);
  const [sendingCampaignId, setSendingCampaignId] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadDashboard() {
    setLoading(true);
    setError("");

    try {
      const [me, leadList, campaignList] = await Promise.all([api.me(), api.listLeads(), api.listCampaigns()]);
      setUser(me);
      setLeads(leadList);
      setCampaigns(campaignList);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  const planLabel = useMemo(() => user?.role || "FREE", [user]);

  const onLogout = () => {
    clearSession();
    window.location.href = "/login";
  };

  const onCreateLead = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.createLead(leadForm);
      setLeadForm({ name: "", email: "", status: "NEW" });
      setMessage("Lead created");
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const onDeleteLead = async (id) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.deleteLead(id);
      setMessage("Lead deleted");
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const onUpdateStatus = async (id, status) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.updateLead(id, { status });
      setMessage("Lead updated");
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const onImportCsv = async (event) => {
    event.preventDefault();
    if (!csvFile) {
      setError("Select a CSV file before upload");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await api.importCsv(csvFile);
      setCsvFile(null);
      setMessage(`${result.imported} leads imported`);
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const onCreateCampaign = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.createCampaign(campaignForm);
      setCampaignForm({ name: "", subject: "", body: "" });
      setMessage("Campaign created");
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const onSendCampaign = async (id) => {
    setSendingCampaignId(id);
    setError("");
    setMessage("");
    try {
      const result = await api.sendCampaign(id);
      setMessage(`Campaign sent to ${result.sent} leads`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSendingCampaignId("");
    }
  };

  const onUpgrade = async () => {
    setBusy(true);
    setError("");
    try {
      const { url } = await api.createCheckoutSession();
      window.location.href = url;
    } catch (requestError) {
      setError(requestError.message);
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="min-h-screen bg-slate-950 p-6 text-white">Loading dashboard...</div>;
  }

  if (!user) {
    return <div className="min-h-screen bg-slate-950 p-6 text-rose-300">Unable to load account data.</div>;
  }

  return (
    <DashboardLayout user={user} onLogout={onLogout}>
      <section className="space-y-2">
        <h1 className="text-3xl font-semibold">Leadflow Pro</h1>
        <p className="text-slate-300">Lead count: {leads.length} | Campaign count: {campaigns.length} | Plan: {planLabel}</p>
        <p className="text-slate-400">Referral code: {user.referralCode}</p>
      </section>

      {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}
      {message ? <p className="mt-2 text-sm text-emerald-300">{message}</p> : null}

      <section className="mt-8 grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="text-xl font-semibold">Create Lead</h2>
          <form onSubmit={onCreateLead} className="mt-3 space-y-3">
            <input
              value={leadForm.name}
              onChange={(event) => setLeadForm((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="Name"
              required
              className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2"
            />
            <input
              value={leadForm.email}
              onChange={(event) => setLeadForm((prev) => ({ ...prev, email: event.target.value }))}
              placeholder="Email"
              type="email"
              required
              className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2"
            />
            <input
              value={leadForm.status}
              onChange={(event) => setLeadForm((prev) => ({ ...prev, status: event.target.value }))}
              placeholder="Status"
              className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-cyan-500 px-4 py-2 font-medium text-slate-950 disabled:opacity-70"
            >
              Add lead
            </button>
          </form>
        </div>

        <div>
          <h2 className="text-xl font-semibold">Import CSV</h2>
          <p className="mt-1 text-sm text-slate-300">Expected headers: name, email, status</p>
          <form onSubmit={onImportCsv} className="mt-3 space-y-3">
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => setCsvFile(event.target.files?.[0] || null)}
              className="block w-full text-sm text-slate-200"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-md border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800 disabled:opacity-70"
            >
              Upload CSV
            </button>
          </form>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-semibold">Leads</h2>
        <div className="mt-3 space-y-2">
          {leads.length === 0 ? <p className="text-sm text-slate-400">No leads yet.</p> : null}
          {leads.map((lead) => (
            <div key={lead.id} className="flex flex-wrap items-center gap-2 border-b border-slate-800 py-2">
              <p className="min-w-36 font-medium">{lead.name}</p>
              <p className="min-w-52 text-slate-300">{lead.email}</p>
              <input
                defaultValue={lead.status}
                onBlur={(event) => {
                  const status = event.target.value.trim();
                  if (status && status !== lead.status) {
                    onUpdateStatus(lead.id, status);
                  }
                }}
                className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-sm"
              />
              <button
                type="button"
                onClick={() => onDeleteLead(lead.id)}
                disabled={busy}
                className="rounded-md border border-rose-500/40 px-3 py-1 text-sm text-rose-300 hover:bg-rose-500/10 disabled:opacity-70"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8 grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="text-xl font-semibold">Create Campaign</h2>
          <form onSubmit={onCreateCampaign} className="mt-3 space-y-3">
            <input
              value={campaignForm.name}
              onChange={(event) => setCampaignForm((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="Campaign name"
              required
              className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2"
            />
            <input
              value={campaignForm.subject}
              onChange={(event) => setCampaignForm((prev) => ({ ...prev, subject: event.target.value }))}
              placeholder="Email subject"
              required
              className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2"
            />
            <textarea
              value={campaignForm.body}
              onChange={(event) => setCampaignForm((prev) => ({ ...prev, body: event.target.value }))}
              placeholder="Email body (HTML allowed)"
              rows={6}
              required
              className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-cyan-500 px-4 py-2 font-medium text-slate-950 disabled:opacity-70"
            >
              Create campaign
            </button>
          </form>
        </div>

        <div>
          <h2 className="text-xl font-semibold">Send Campaign</h2>
          <div className="mt-3 space-y-2">
            {campaigns.length === 0 ? <p className="text-sm text-slate-400">No campaigns yet.</p> : null}
            {campaigns.map((campaign) => (
              <div key={campaign.id} className="flex items-center justify-between border-b border-slate-800 py-2">
                <div>
                  <p className="font-medium">{campaign.name}</p>
                  <p className="text-sm text-slate-300">{campaign.subject}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onSendCampaign(campaign.id)}
                  disabled={sendingCampaignId === campaign.id}
                  className="rounded-md border border-slate-700 px-3 py-1 text-sm hover:bg-slate-800 disabled:opacity-70"
                >
                  {sendingCampaignId === campaign.id ? "Sending..." : "Send"}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-semibold">Billing</h2>
        <p className="mt-1 text-sm text-slate-300">Upgrade to PRO for unlimited leads and premium sending workflows.</p>
        <button
          type="button"
          onClick={onUpgrade}
          disabled={busy || user.role === "PRO"}
          className="mt-3 rounded-md bg-emerald-500 px-4 py-2 font-medium text-slate-950 disabled:opacity-70"
        >
          {user.role === "PRO" ? "You are on PRO" : "Upgrade to PRO (€19/month)"}
        </button>
      </section>
    </DashboardLayout>
  );
}