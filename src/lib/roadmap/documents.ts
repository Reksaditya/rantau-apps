import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Roadmap, RoadmapStage, RoadmapTask } from "@/types/database";

export type ExportStage = Pick<RoadmapStage, "title" | "goal" | "description" | "estimated_duration"> & {
  tasks: Pick<RoadmapTask, "title" | "description" | "status" | "expected_output">[];
};

const labels = {
  not_started: "Belum dimulai", in_progress: "Sedang dikerjakan", completed: "Selesai",
};

export function getRoadmapSections(roadmap: Roadmap) {
  return [
    ["Ringkasan bisnis", roadmap.business_summary],
    ["Masalah dan peluang pasar", roadmap.problem_opportunity_analysis],
    ["Target pelanggan", roadmap.target_market_analysis],
    ["Validasi atau evaluasi usaha", roadmap.validation_or_evaluation],
    ["Keunggulan produk", roadmap.value_proposition],
    ["Model bisnis dan pendapatan", roadmap.business_model_revenue],
    ["Estimasi modal dan biaya", roadmap.capital_cost_estimation],
    ["Pemasaran dan akuisisi", roadmap.marketing_acquisition_strategy],
    ["Rencana operasional", roadmap.operational_plan],
  ];
}

export function exportRoadmap(roadmap: Roadmap, stages: ExportStage[]) {
  return [
    "# " + roadmap.title, "Versi " + roadmap.version,
    ...getRoadmapSections(roadmap).flatMap(([title, body]) => ["## " + title, body]),
    "## Tahapan implementasi",
    ...stages.flatMap((stage) => [
      "### " + stage.title, stage.goal, stage.description, "Durasi " + stage.estimated_duration,
      ...stage.tasks.map((task) => "- **" + task.title + "** (" + labels[task.status] + ") — " +
        task.description + " Hasil: " + task.expected_output),
    ]),
    "## Risiko dan mitigasi", ...roadmap.risks_and_mitigation.map((risk) => "- " + risk.risk + " — " + risk.mitigation),
    "## Prioritas berikutnya", ...roadmap.next_priority_actions.map((action) => "- " + action),
    "## Catatan estimasi", roadmap.disclaimer_note,
  ].join("\n\n");
}

export function exportPitch(roadmap: Roadmap, stages: ExportStage[]) {
  const slides = [
    ["Ide dan visi usaha", roadmap.business_summary],
    ["Masalah dan peluang", roadmap.problem_opportunity_analysis],
    ["Solusi dan keunggulan", roadmap.value_proposition],
    ["Pelanggan sasaran", roadmap.target_market_analysis],
    ["Bukti dan validasi", roadmap.validation_or_evaluation + "\n\nTambahkan hasil wawancara, uji pasar, atau penjualan yang sudah terverifikasi."],
    ["Pendapatan dan strategi pasar", roadmap.business_model_revenue + "\n\n" + roadmap.marketing_acquisition_strategy],
    ["Rencana dan kebutuhan modal", roadmap.capital_cost_estimation + "\n\n" + stages.map((stage) => "- " + stage.title + " — " + stage.goal).join("\n")],
    ["Permintaan dan langkah berikutnya", roadmap.next_priority_actions.map((action) => "- " + action).join("\n") +
      "\n\nTambahkan target pendanaan, kemitraan, atau dukungan yang ingin Anda minta."],
  ];
  return ["# Kerangka Pitch — " + roadmap.business_name,
    ...slides.map(([heading, content], index) => "## Slide " + (index + 1) + " — " + heading + "\n\n" + content),
    "## Catatan estimasi\n\n" + roadmap.disclaimer_note].join("\n\n");
}

function pdfText(text: string, font: PDFFont) {
  const supported = new Set(font.getCharacterSet());
  return Array.from(text.normalize("NFC").replace(/[–—−]/g, "-")).map((character) =>
    character === "\n" || supported.has(character.codePointAt(0) ?? 0) ? character : "?"
  ).join("");
}

function wrap(text: string, font: PDFFont, size: number, width: number) {
  return pdfText(text, font).split(/\n/).flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const combined = line ? line + " " + word : word;
      if (font.widthOfTextAtSize(combined, size) <= width) {
        line = combined;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const character of word) {
        if (font.widthOfTextAtSize(line + character, size) > width) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    lines.push(line);
    return lines;
  });
}

export async function exportReadinessPdf(roadmap: Roadmap, stages: ExportStage[], full: boolean) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Laporan kesiapan bisnis Rintis");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(23 / 255, 43 / 255, 37 / 255);
  const green = rgb(22 / 255, 107 / 255, 83 / 255);
  const tasks = stages.flatMap((stage) => stage.tasks);
  const completed = tasks.filter(({ status }) => status === "completed").length;

  function addPage() {
    const next = pdf.addPage([595, 842]);
    next.drawText("RINTIS  /  KESIAPAN BISNIS", { x: 52, y: 804, size: 10, font: bold, color: green });
    next.drawLine({ start: { x: 52, y: 791 }, end: { x: 543, y: 791 }, thickness: 0.7, color: green });
    return next;
  }

  let page: PDFPage = addPage();
  let y = 758;
  function write(text: string, type: PDFFont, size: number, heading = false) {
    const spacing = size * 1.45;
    for (const line of wrap(text, type, size, 491)) {
      if (y < 62) {
        page = addPage();
        y = 758;
      }
      if (line) page.drawText(line, { x: 52, y, font: type, size, color: heading ? green : ink });
      y -= spacing;
    }
  }

  function section(title: string, body: string) {
    if (y < 100) { page = addPage(); y = 758; }
    write(title, bold, 12, true);
    write(body, font, 10.5);
    y -= 14;
  }

  write(roadmap.business_name, bold, 26);
  write((full ? "Laporan lengkap" : "Ringkasan kesiapan") + " | Roadmap versi " + roadmap.version, font, 11);
  y -= 20;
  section("Progres implementasi", completed + " dari " + tasks.length + " tugas selesai (" +
    (tasks.length ? Math.round(100 * completed / tasks.length) : 0) + "%). Progres dihitung dari status tugas pada roadmap.");
  section("Ringkasan bisnis", roadmap.business_summary);
  if (full) {
    for (const [title, body] of getRoadmapSections(roadmap).slice(1)) section(title, body);
    for (const stage of stages) {
      section(stage.title, stage.goal + "\n" + stage.tasks.map((task) => "- " + task.title + " | " + labels[task.status]).join("\n"));
    }
    section("Risiko dan mitigasi", roadmap.risks_and_mitigation.map((risk) => "- " + risk.risk + " - " + risk.mitigation).join("\n"));
  } else {
    section("Tahapan yang masih terbuka", stages.filter(({ tasks }) => tasks.some(({ status }) => status !== "completed"))
      .map(({ title }) => "- " + title).join("\n") || "Semua tugas pada tahapan roadmap sudah selesai.");
  }
  section("Prioritas berikutnya", roadmap.next_priority_actions.map((action) => "- " + action).join("\n"));
  section("Catatan estimasi", roadmap.disclaimer_note);

  const pages = pdf.getPages();
  pages.forEach((sheet, index) => {
    sheet.drawText((index + 1) + " / " + pages.length, { x: 518, y: 35, font, size: 9, color: green });
  });
  return pdf.save();
}
