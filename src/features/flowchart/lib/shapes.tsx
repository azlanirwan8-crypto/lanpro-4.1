/**
 * Render bentuk SVG kustom untuk kanvas Flowchart.
 *
 * Lapisan presentasi murni: menerima data node, mengembalikan markup. Tidak
 * memegang state, tidak memanggil API.
 * Dipecah secara modular per domain bentuk (Item #7 — Pemecahan Berkas Raksasa).
 */

import React from "react";
import type { FlowNode } from "../types";
import { colorPaletteHex } from "../constants";
import { warnaSumberBentuk, idGradienSumber } from "./gayaBentuk";
import { isianKanvasGelap, LATAR_KANVAS_GELAP, warnaKontrasKanvas } from "./warnaAdaptif";
import { warnaTeksAman } from "./gayaImpor";
import { renderBasicShape, renderBasicPreviewIcon } from "./shapes/basicShapes";
import { renderAwsShape, renderAwsPreviewIcon } from "./shapes/awsShapes";
import { renderUmlShape, renderUmlPreviewIcon } from "./shapes/umlShapes";
import { renderProcessShape, renderProcessPreviewIcon } from "./shapes/processShapes";
import { renderAzureShape, renderAzurePreviewIcon } from "./shapes/azureShapes";
import { renderBpmnShape, renderBpmnPreviewIcon } from "./shapes/bpmnShapes";
import { ekstraTypes, renderEkstraShape, renderEkstraPreviewIcon } from "./shapes/ekstraShapes";

export const customSvgTypes = [
  ...ekstraTypes,
  "circle",
  "oval",
  "triangle",
  "callout",
  "star",
  "arrowRight",
  "arrowLeft",
  "arrowLeftRight",
  "pentagon",
  "octagon",
  "hexagon",
  "trapezoid",
  "cross",
  "curlyLeft",
  "curlyRight",
  "chevron",
  "delay",
  "awsLambda",
  "awsEc2",
  "awsS3",
  "awsVpc",
  "awsRds",
  "awsCloudwatch",
  "awsDynamo",
  "umlClass",
  "umlInterface",
  "umlUseCase",
  "umlBoundary",
  "umlControl",
  "umlEntity",
  "umlNote",
  "multiDocument",
  "manualInput",
  "manualOperation",
  "preparation",
  "display",
  "summingJunction",
  "collate",
  "connectorOr",
  "sort",
  "merge",
  "azureUser",
  "azureSql",
  "azureFunctions",
  "azureKeyVault",
  "azureCosmos",
  "azurePowerBi",
  "azureVm",
  "azureStorage",
  "bpmnActivity",
  "bpmnEvent",
  "bpmnGateway",
  "bpmnDataStore",
  "bpmnDataObject",
  "bpmnEventEnd",
];

export function renderCustomSvgShape(
  node: FlowNode,
  canvasTheme: "miro" | "blueprint",
  isSelected: boolean,
  isHovered: boolean = false,
  isDragging: boolean = false,
  isSourceOfConnect: boolean = false
) {
  const isBlueprint = canvasTheme === "blueprint";

  // #657 — hex dari berkas sumber, bila ada. Papan gelap dan status seleksi tetap
  // di atasnya: itu penanda, bukan warna bentuk.
  const warnaSumber = warnaSumberBentuk(node);
  // #669 — hex gradien dari berkas sumber, lewat pintu yang sama dengan hex lain.
  const hexGradien = node.gradientHex ? warnaTeksAman(node.gradientHex) : null;

  // Fallback or exact styling based on blueprint context
  const fillCol = node.fillNone
    ? "none"
    : // #669 - `gradientColor=`: isian menjadi gradasi. Yang dihitung di sini
      // hanya RUJUKANNYA; `<linearGradient>`-nya dirender per bentuk di
      // `FlowchartNode.tsx`, dan keduanya memakai `idGradienSumber()` supaya
      // tidak ada dua tulisan tangan atas satu nama.
      hexGradien
      ? `url(#${idGradienSumber(node.id)})`
      : isBlueprint
        ? isianKanvasGelap(
            warnaSumber.isi ?? (colorPaletteHex[node.color] || colorPaletteHex.indigo).bg
          )
        : warnaSumber.isi || `url(#grad-${node.color || "indigo"})`;

  const strokeCol = isSelected
    ? "#8b5cf6"
    : isSourceOfConnect
      ? "#f43f5e"
      : isBlueprint
        ? warnaKontrasKanvas(
            warnaSumber.tepi ?? (colorPaletteHex[node.color] || colorPaletteHex.indigo).stroke,
            LATAR_KANVAS_GELAP,
            3
          )
        : warnaSumber.tepi || colorPaletteHex[node.color]?.stroke || "#6366f1";

  // #655 — polanya 3,3 seperti draw.io, bukan 5,5. #666 — kecuali berkas sumber
  // menulis `dashPattern=` sendiri; itu yang berlaku, apa pun angkanya.
  const strokeDash = node.borderStyle === "dashed" ? node.dashPattern || "3,3" : "none";
  /**
   * #638 pernah mengunci 1 px untuk SEMUA bentuk ("2 px membuat tepi bentuk
   * setebal stiker"). #655 mengembalikan hak sumber: draw.io sendiri bawaannya
   * 1 px, dan nilai dari berkas yang diimpor sekarang benar-benar dipakai,
   * bukan dibuang di jalan.
   */
  const strokeWidth = node.borderStyle === "none" ? "0" : String(node.strokeWidth ?? 1);

  // Compute modern layered drop shadows for maximum softness and 3D feel
  const shadowFilter = isBlueprint
    ? "none"
    : isDragging
      ? "drop-shadow(0 20px 25px rgba(0,0,0,0.18)) drop-shadow(0 10px 10px rgba(0,0,0,0.12))"
      : isSourceOfConnect
        ? "drop-shadow(0 12px 20px rgba(244, 63, 94, 0.45))"
        : isSelected
          ? "drop-shadow(0 12px 20px rgba(139, 92, 246, 0.3))"
          : isHovered
            ? "drop-shadow(0 10px 15px rgba(0,0,0,0.12))"
            : "none"; // #627 — tanpa halo saat diam: bayangan permanen membuat tepi bentuk terlihat lembek

  // Common props
  const svgProps = {
    className:
      "w-full h-full absolute inset-0 pointer-events-none transition-colors duration-200 overflow-visible",
    viewBox: "0 0 100 100",
    preserveAspectRatio: "none" as const,
    style: { filter: shadowFilter, transition: "filter 0.2s ease-in-out" },
  };

  const elementProps = {
    fill: fillCol,
    stroke: strokeCol,
    strokeWidth: parseFloat(strokeWidth),
    strokeDasharray: strokeDash === "none" ? undefined : strokeDash,
    vectorEffect: "non-scaling-stroke",
    strokeLinejoin: "round" as const,
    className: "transition-colors duration-300",
  };

  return (
    renderBasicShape(node, svgProps, elementProps, strokeCol) ||
    renderAwsShape(node, svgProps, elementProps, isBlueprint, isSelected) ||
    renderUmlShape(node, svgProps, elementProps, isBlueprint, isSelected) ||
    renderProcessShape(node, svgProps, elementProps, isSelected) ||
    renderAzureShape(node, svgProps, elementProps, isBlueprint, isSelected) ||
    renderBpmnShape(node, svgProps, elementProps, isBlueprint, isSelected) ||
    renderEkstraShape(node, svgProps, elementProps) ||
    null
  );
}

export function renderMiniPreviewIcon(type: string) {
  const commonProps = {
    className:
      "w-8 h-8 text-indigo-500 fill-indigo-50 stroke-indigo-400 transition-colors duration-150",
    viewBox: "0 0 100 100",
  };
  const elementProps = {
    fill: "rgba(99, 102, 241, 0.08)",
    stroke: "currentColor",
    strokeWidth: 3,
    vectorEffect: "non-scaling-stroke",
  };

  return (
    renderBasicPreviewIcon(type, commonProps, elementProps) ||
    renderAwsPreviewIcon(type, commonProps, elementProps) ||
    renderUmlPreviewIcon(type, commonProps, elementProps) ||
    renderProcessPreviewIcon(type, commonProps, elementProps) ||
    renderAzurePreviewIcon(type, commonProps, elementProps) ||
    renderBpmnPreviewIcon(type, commonProps, elementProps) ||
    renderEkstraPreviewIcon(type, commonProps, elementProps) || (
      <div className="w-5 h-5 bg-indigo-500 rounded-sm" />
    )
  );
}
