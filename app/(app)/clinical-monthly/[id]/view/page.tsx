"use client"

import { use } from "react"
import { ClinicalMonthlyDetail } from "../../components/ClinicalMonthlyDetail"

export default function ViewClinicalMonthlyPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = use(params)
  return <ClinicalMonthlyDetail id={id} readOnly />
}
