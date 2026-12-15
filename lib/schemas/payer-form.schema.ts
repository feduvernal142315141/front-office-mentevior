import { z } from "zod"

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const payerBaseFormSchema = z.object({
  name: z.string().min(1, "Name is required").max(200, "Name must be less than 200 characters"),

  logo: z.string().min(1, "Logo is required"),

  phone: z.string()
    .refine(
      (val) => {
        const digits = val.replace(/\D/g, "")
        return val.trim() === "" || (digits.length >= 10 && digits.length <= 11)
      },
      { message: "Phone must have 10 or 11 digits (including country code if applicable)" }
    ).default(""),

  email: z.string()
    .min(1, "Email is required")
    .max(100, "Email must be less than 100 characters")
    .refine((val) => emailRegex.test(val), { message: "Invalid email format" }),

  externalId: z.string().min(1, "External ID is required").max(100, "External ID must be less than 100 characters"),

  groupNumber: z.string().min(1, "Group number is required").max(100, "Group number must be less than 100 characters"),

  addressLine1: z.string().max(200, "Address line 1 must be less than 200 characters").default(""),

  addressLine2: z.string().max(200).optional().or(z.literal("")),

  city: z.string().max(100, "City must be less than 100 characters").default(""),

  countryId: z.string().default(""),

  stateId: z.string().default(""),

  zipCode: z.string()
    .refine((val) => val.trim() === "" || /^\d{5}$/.test(val), { message: "ZIP Code must be exactly 5 digits" }).default(""),

  description: z.string().max(2000).optional().or(z.literal("")),
})

export type PayerBaseFormValues = z.infer<typeof payerBaseFormSchema>

export const payerPlanSchema = z.object({
  planName: z.string().min(1, "Plan Name is required").max(200, "Plan Name must be less than 200 characters"),
  insurancePlanTypeId: z.string().min(1, "Plan Type is required"),
})

export type PayerPlanFormValues = z.infer<typeof payerPlanSchema>

export const payerFullFormSchema = payerBaseFormSchema.extend({
  payerPlans: z.array(payerPlanSchema).min(1, "At least one plan is required"),
})

export type PayerFullFormValues = z.infer<typeof payerFullFormSchema>

export const getPayerBaseFormDefaults = (): PayerFullFormValues => ({
  name: "",
  logo: "",
  phone: "",
  email: "",
  externalId: "",
  groupNumber: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  countryId: "",
  stateId: "",
  zipCode: "",
  description: "",
  payerPlans: [
    {
      planName: "",
      insurancePlanTypeId: "",
    },
  ],
})
