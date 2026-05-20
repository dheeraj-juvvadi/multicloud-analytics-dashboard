import Header from '../components/layout/Header';
import TrendChart from '../components/dashboard/TrendChart';
import CorrelationPanel from '../components/analytics/CorrelationPanel';
import InsightCard from '../components/dashboard/InsightCard';
import StatusOverlay from '../components/shared/StatusOverlay';

export default function AnalyticsPage({ cloudData }) {
  const { status, error, analytics, refetch, deliveryData, marketingData, feedbackData, customerSegments, productData, overview } = cloudData;

  if (status !== 'success') {
    return (
      <>
        <Header title="ANALYTICS" subtitle="MODULE 02 — BLINKIT INSIGHT ENGINE" />
        <div className="p-6 lg:p-8">
          <StatusOverlay status={status} error={error} onRetry={refetch} />
        </div>
      </>
    );
  }

  const { merged, correlations, insights } = analytics;

  const o = overview?.orders || {};
  const d = overview?.delivery || {};
  const m = overview?.marketing || {};
  const f = overview?.feedback || {};
  const p = overview?.products || {};

  return (
    <>
      <Header title="ANALYTICS" subtitle="MODULE 02 — BLINKIT INSIGHT ENGINE" />

      <div className="p-6 lg:p-8 space-y-8">
        {/* Hero stat */}
        <section className="border-2 border-swiss-fg bg-swiss-muted swiss-grid-pattern p-8 lg:p-12">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-swiss-accent text-[10px] font-black tracking-[0.2em]">M2</span>
            <span className="text-[9px] font-bold tracking-[0.2em] text-black/30 uppercase">
              BLINKIT ANALYTICS ENGINE — GCP BIGQUERY
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-6">
            <HeroStat label="TOTAL ORDERS" value={Number(o.totalOrders || 0).toLocaleString()} />
            <HeroStat label="CUSTOMERS" value={Number(o.uniqueCustomers || 0).toLocaleString()} />
            <HeroStat label="DELIVERY PARTNERS" value={Number(d.totalPartners || 0).toLocaleString()} />
            <HeroStat label="MARKETING CAMPAIGNS" value={Number(m.totalCampaigns || 0).toLocaleString()} />
            <HeroStat label="PRODUCT CATEGORIES" value={Number(p.totalCategories || 0).toLocaleString()} />
          </div>
        </section>

        {/* Trend deep dives — Revenue & Orders */}
        <section>
          <SectionLabel prefix="01" title="REVENUE & ORDER TRENDS" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <TrendChart
              data={merged}
              title="MONTHLY REVENUE"
              prefix="1A"
              dataKeys={['revenue']}
              colors={['#FF3000']}
              height={260}
            />
            <TrendChart
              data={merged}
              title="ORDERS VS ACTIVE CUSTOMERS"
              prefix="1B"
              dataKeys={['orders', 'activeUsers']}
              colors={['#000000', '#FF3000']}
              height={260}
            />
          </div>
        </section>

        {/* Delivery Analytics */}
        {deliveryData && deliveryData.length > 0 && (
          <section>
            <SectionLabel prefix="02" title="DELIVERY PERFORMANCE ANALYSIS" />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <TrendChart
                data={deliveryData.map(r => ({
                  month: r.month?.toUpperCase?.() || r.month,
                  avgDeliveryMins: Number(r.avgDeliveryMins),
                  avgDistanceKm: Number(r.avgDistanceKm),
                }))}
                title="DELIVERY TIME VS DISTANCE"
                prefix="2A"
                dataKeys={['avgDeliveryMins', 'avgDistanceKm']}
                colors={['#000000', '#FF3000']}
                height={260}
              />
              <TrendChart
                data={deliveryData.map(r => ({
                  month: r.month?.toUpperCase?.() || r.month,
                  onTimeCount: Number(r.onTimeCount),
                  delayedCount: Number(r.delayedCount),
                }))}
                title="ON-TIME VS DELAYED DELIVERIES"
                prefix="2B"
                dataKeys={['onTimeCount', 'delayedCount']}
                colors={['#22c55e', '#FF3000']}
                height={260}
              />
            </div>
          </section>
        )}

        {/* Customer Segments */}
        {customerSegments && customerSegments.length > 0 && (
          <section>
            <SectionLabel prefix="03" title="CUSTOMER SEGMENTATION" />
            <div className="border-2 border-swiss-fg bg-white">
              <div className="grid grid-cols-4 gap-0 border-b-2 border-swiss-fg bg-swiss-muted px-6 py-3">
                <span className="text-[9px] font-black tracking-[0.15em] uppercase">SEGMENT</span>
                <span className="text-[9px] font-black tracking-[0.15em] uppercase text-right">COUNT</span>
                <span className="text-[9px] font-black tracking-[0.15em] uppercase text-right">AVG ORDER VALUE</span>
                <span className="text-[9px] font-black tracking-[0.15em] uppercase text-right">AVG ORDERS</span>
              </div>
              {customerSegments.map((seg, i) => (
                <div key={i} className="grid grid-cols-4 gap-0 px-6 py-4 border-b border-black/5 hover:bg-swiss-muted transition-colors">
                  <span className="text-xs font-black tracking-[0.1em] uppercase">{seg.segment}</span>
                  <span className="text-sm font-black text-right">{Number(seg.count).toLocaleString()}</span>
                  <span className="text-sm font-black text-right">₹{Number(seg.avgOrderValue).toLocaleString('en-IN')}</span>
                  <span className="text-sm font-black text-right">{seg.avgTotalOrders}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Product Categories */}
        {productData && productData.length > 0 && (
          <section>
            <SectionLabel prefix="04" title="PRODUCT CATEGORY BREAKDOWN" />
            <div className="border-2 border-swiss-fg bg-white">
              <div className="grid grid-cols-5 gap-0 border-b-2 border-swiss-fg bg-swiss-muted px-6 py-3">
                <span className="text-[9px] font-black tracking-[0.15em] uppercase">CATEGORY</span>
                <span className="text-[9px] font-black tracking-[0.15em] uppercase text-right">PRODUCTS</span>
                <span className="text-[9px] font-black tracking-[0.15em] uppercase text-right">AVG PRICE</span>
                <span className="text-[9px] font-black tracking-[0.15em] uppercase text-right">MARGIN %</span>
                <span className="text-[9px] font-black tracking-[0.15em] uppercase text-right">UNITS SOLD</span>
              </div>
              {productData.map((cat, i) => (
                <div key={i} className="grid grid-cols-5 gap-0 px-6 py-4 border-b border-black/5 hover:bg-swiss-muted transition-colors">
                  <span className="text-xs font-black tracking-[0.1em] uppercase">{cat.category}</span>
                  <span className="text-sm font-black text-right">{Number(cat.productCount).toLocaleString()}</span>
                  <span className="text-sm font-black text-right">₹{Number(cat.avgPrice).toLocaleString('en-IN')}</span>
                  <span className="text-sm font-black text-right">{cat.avgMargin}%</span>
                  <span className="text-sm font-black text-right">{Number(cat.totalUnitsSold).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Correlations */}
        <section>
          <SectionLabel prefix="05" title="CORRELATION ANALYSIS" />
          <CorrelationPanel correlations={correlations} />
        </section>

        {/* All insights */}
        {insights.length > 0 && (
          <section>
            <SectionLabel prefix="06" title="ALL INSIGHTS" />
            <div className="space-y-4 stagger-children">
              {insights.map((insight) => (
                <div key={insight.id} className="animate-slide-up">
                  <InsightCard insight={insight} />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}

function HeroStat({ label, value }) {
  return (
    <div>
      <p className="text-3xl lg:text-4xl font-black tracking-tighter">{value}</p>
      <p className="text-[9px] font-bold tracking-[0.15em] text-black/35 uppercase mt-1">{label}</p>
    </div>
  );
}

function SectionLabel({ prefix, title }) {
  return (
    <div className="flex items-baseline gap-3 mb-5">
      <span className="text-swiss-accent text-[10px] font-black tracking-[0.2em]">{prefix}</span>
      <h2 className="text-xs font-black tracking-[0.15em] uppercase text-black/50">{title}</h2>
      <div className="flex-1 border-b border-black/10 ml-3" />
    </div>
  );
}
