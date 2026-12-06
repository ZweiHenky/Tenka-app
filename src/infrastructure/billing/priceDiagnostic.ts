import type { PurchasesOfferings, PurchasesStoreProduct } from "react-native-purchases"
import { BillingPackageResolutionError, resolveBillingPackage, type BillingPackageSelection } from "./revenueCatPackage"
import { RevenueCatRuntimeError } from "./revenueCatRuntime"

export class PriceDiagnosticError extends Error {
  constructor(public readonly report: string) {
    super("No pudimos obtener el precio de la tienda")
    this.name = "PriceDiagnosticError"
  }
}

// Only catalog identifiers and enumerated codes are exported. Never serialize SDK
// errors: messages/userInfo can contain receipts, identities or credentials.
const identifier = (value: unknown) => typeof value === "string" && /^[\w.$:/-]{1,160}$/.test(value) ? value : "no disponible"

const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" ? value as Record<string, unknown> : {}
const numericCode = (value: unknown) => /^-?\d{1,6}$/.test(String(value)) ? String(value) : "UNKNOWN"

function errorDetails(error: unknown): string[] {
  const root = record(error)
  const info = record(root.userInfo)
  const lines: string[] = []
  for (const source of [root, info]) {
    const readable = source.readableErrorCode ?? source.readable_error_code
    if (typeof readable === "string" && /^[A-Z_]{3,80}$/.test(readable)) lines.push(`SDK legible: ${readable}`)
  }
  const underlying = record(info.underlyingError ?? root.underlyingError ?? info.NSUnderlyingError)
  for (const source of [root, underlying]) {
    const domain = source.domain
    if (typeof domain === "string" && ["SKErrorDomain", "ASDErrorDomain", "AMSErrorDomain", "NSURLErrorDomain", "StoreKit.StoreKitError", "RevenueCat.ErrorCode"].includes(domain)) {
      lines.push(`Error nativo: ${domain}; código: ${numericCode(source.code)}`)
    }
  }
  // Recognize known messages without exporting arbitrary text from native errors.
  const detail = [root.message, info.underlyingErrorMessage, underlying.message, underlying.localizedDescription].filter((value): value is string => typeof value === "string").join(" ").slice(0, 8000)
  if (/none of the products|products.*could not be fetched|products.*could be fetched/i.test(detail)) lines.push("Detalle: STORE_PRODUCTS_UNAVAILABLE")
  if (/no products.*registered|no products.*configured/i.test(detail)) lines.push("Detalle: NO_CONFIGURED_PRODUCTS")
  if (/api key.*invalid|invalid.*api key/i.test(detail)) lines.push("Detalle: INVALID_API_KEY")
  return [...new Set(lines)]
}

async function bounded<T>(operation: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([operation(), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("DIAGNOSTIC_TIMEOUT")), 8000)
    })])
  } finally { if (timer) clearTimeout(timer) }
}

export async function loadDiagnosedPrice(input: {
  selection: BillingPackageSelection
  context: string
  attach: () => Promise<{ status: string }>
  getOfferings: () => Promise<PurchasesOfferings>
  getProducts?: () => Promise<PurchasesStoreProduct[]>
  getStorefront?: () => Promise<{ countryCode: string } | null>
}) {
  let stage = "SDK_ATTACH"
  const lines = ["Diagnóstico de precio v2", input.context,
    `Esperado: ${identifier(input.selection.offeringId)} / ${identifier(input.selection.packageId)}`,
    `Producto: ${identifier(input.selection.productIdentifier)}; periodo: ${identifier(input.selection.subscriptionPeriod)}`]
  try {
    const attached = await input.attach()
    if (attached.status !== "READY") throw new RevenueCatRuntimeError("DETACHED", "SDK no disponible")
    stage = "STORE_OFFERINGS"
    const offerings = await input.getOfferings()
    lines.push(`Offerings recibidos: ${Object.keys(offerings.all).slice(0, 30).map(identifier).join(", ") || "ninguno"}`)
    const offering = offerings.all[input.selection.offeringId]
    for (const item of offering?.availablePackages.slice(0, 10) ?? []) {
      lines.push(`Recibido: ${identifier(item.identifier)} / ${identifier(item.product.identifier)}; periodo: ${identifier(item.product.subscriptionPeriod)}; precio: ${!!item.product.priceString?.trim()}; moneda: ${identifier(item.product.currencyCode)}`)
    }
    stage = "PACKAGE_VALIDATION"
    const selected = resolveBillingPackage(offerings, input.selection)
    return { price: selected.product.priceString, currency: selected.product.currencyCode }
  } catch (error) {
    const code = error instanceof BillingPackageResolutionError ? error.reason
      : error instanceof RevenueCatRuntimeError ? error.code
        : numericCode(record(error).code) !== "UNKNOWN" ? `SDK_${numericCode(record(error).code)}` : "UNKNOWN"
    lines.push(`Etapa: ${stage}`, `Código: ${code}`, ...errorDetails(error))
    if (stage === "STORE_OFFERINGS") {
      const [products, storefront] = await Promise.all([
        input.getProducts ? bounded(input.getProducts).then((items) => {
          const expected = items.find((item) => item.identifier === input.selection.productIdentifier)
          return expected
            ? `Consulta directa: PRODUCT_FOUND; periodo: ${identifier(expected.subscriptionPeriod)}; precio disponible: ${!!expected.priceString?.trim()}; moneda: ${identifier(expected.currencyCode)}\nInterpretación: la tienda devuelve el producto; revisar Offerings y configuración RevenueCat.`
            : "Consulta directa: PRODUCT_NOT_RETURNED\nInterpretación: la tienda no devuelve el producto esperado; revisar disponibilidad, acuerdos y propagación."
        }).catch((probeError) => `Consulta directa: PRODUCT_QUERY_FAILED; código: ${numericCode(record(probeError).code)}\n${errorDetails(probeError).join("\n")}`) : Promise.resolve("Consulta directa: no disponible"),
        input.getStorefront ? bounded(input.getStorefront).then((value) => `Región de tienda: ${value && /^[A-Z]{2,3}$/.test(value.countryCode) ? value.countryCode : "no disponible"}`)
          .catch(() => "Región de tienda: consulta fallida") : Promise.resolve("Región de tienda: no disponible"),
      ])
      lines.push(products, storefront)
    }
    throw new PriceDiagnosticError(lines.join("\n"))
  }
}
