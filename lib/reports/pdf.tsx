// The printed report (§8): calm. White background, the same in/out colours, no effects.

import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatKsh, formatMonth } from "@/lib/format";
import type { ExportReport } from "./export-shape";

const IN = "#00756D";
const OUT = "#B4441C";
const MUTED = "#55585E";
const LINE = "#DADDE2";

const s = StyleSheet.create({
  page: { padding: 40, fontSize: 10, fontFamily: "Helvetica", color: "#0B0C0E", backgroundColor: "#FFFFFF" },
  brand: { fontSize: 9, color: MUTED, marginBottom: 4 },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold" },
  sub: { fontSize: 9, color: MUTED, marginTop: 2, marginBottom: 18 },
  h2: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 16, marginBottom: 6 },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3, borderBottomWidth: 0.5, borderBottomColor: LINE },
  total: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4, fontFamily: "Helvetica-Bold" },
  cols: { flexDirection: "row", gap: 24 },
  col: { flex: 1 },
  muted: { color: MUTED },
  foot: { position: "absolute", bottom: 24, left: 40, right: 40, fontSize: 8, color: MUTED, flexDirection: "row", justifyContent: "space-between" },
});

// The built-in PDF font has no "−" or "✓": use a plain hyphen and words instead.
const plain = (t: string) => t.replace(/−/g, "-").replace(/Balanced ✓/g, "Balanced: matches M-PESA").replace(/ ?✓/g, "");
const ksh = (c: number) => formatKsh(c, { decimals: false });
const signed = (c: number) => plain(formatKsh(c, { decimals: false, sign: true }));

function Row({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={s.row}>
      <Text>{plain(label)}</Text>
      <Text style={color ? { color } : undefined}>{plain(value)}</Text>
    </View>
  );
}

function ReportPdf({ r, generatedAt }: { r: ExportReport; generatedAt: string }) {
  const many = r.months.length > 1;
  return (
    <Document title={r.title} author="Hazina">
      <Page size="A4" style={s.page}>
        <Text style={s.brand}>HAZINA · Youth group treasury</Text>
        <Text style={s.title}>{r.title}</Text>
        <Text style={s.sub}>{r.partial ? "Figures so far: the month isn't over yet." : "All figures in Kenya shillings."}</Text>

        <Text style={s.h2}>Kitty</Text>
        <Row label="Opening balance" value={ksh(r.opening)} />
        <Row label="+ Money in" value={`+${ksh(r.moneyIn)}`} color={IN} />
        <Row label="− Money out" value={`−${ksh(r.moneyOut)}`} color={OUT} />
        {r.cashHeld !== 0 && <Row label={r.cashHeld > 0 ? "− Cash held, not yet deposited" : "+ Cash deposited from earlier"} value={signed(-r.cashHeld)} />}
        <View style={s.total}>
          <Text>Closing balance</Text>
          <Text>
            {ksh(r.closing)} ({signed(r.closing - r.opening)})
          </Text>
        </View>

        <View style={s.cols}>
          <View style={s.col}>
            <Text style={s.h2}>Money in by source</Text>
            {r.inRows.length ? r.inRows.map((x) => <Row key={x.label} label={x.label} value={ksh(x.amount)} color={IN} />) : <Text style={s.muted}>None</Text>}
          </View>
          <View style={s.col}>
            <Text style={s.h2}>Money out by item</Text>
            {r.outRows.length ? r.outRows.map((x) => <Row key={x.label} label={x.label} value={ksh(x.amount)} color={OUT} />) : <Text style={s.muted}>None</Text>}
          </View>
        </View>

        {r.events.length > 0 && (
          <>
            <Text style={s.h2}>Events and collections</Text>
            {r.events.map((e) => (
              <Row key={e.name} label={`${e.name} · ${e.paidCount} paid · in ${ksh(e.collected)} · out ${ksh(e.spent)}`} value={signed(e.result)} color={e.result >= 0 ? IN : OUT} />
            ))}
          </>
        )}

        {many && (
          <>
            <Text style={s.h2}>Month by month</Text>
            {r.months.map((m) => (
              <Row key={m.month} label={formatMonth(m.month)} value={`+${ksh(m.moneyIn)}   −${ksh(m.moneyOut)}   kitty ${ksh(m.closing)}`} />
            ))}
          </>
        )}

        <Text style={s.h2}>Balance check</Text>
        <Text>{plain(r.check ?? "Not checked against M-PESA yet.")}</Text>

        <View style={s.foot} fixed>
          <Text>{r.period}</Text>
          <Text>Produced by Hazina · {generatedAt}</Text>
        </View>
      </Page>
    </Document>
  );
}

export function reportPdf(r: ExportReport, generatedAt: string) {
  return renderToBuffer(<ReportPdf r={r} generatedAt={generatedAt} />);
}
