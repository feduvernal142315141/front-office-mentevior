import { describe, expect, it, vi } from "vitest"

const post = vi.fn()
vi.mock("@/lib/services/apiConfig", () => ({ default: { post: (...args: unknown[]) => post(...args) } }))

import { RICH_TEXT_IMAGE_ENDPOINT, uploadRichTextImage } from "@/lib/modules/files/services/rich-text-image-upload.service"

const file = new File(["png"], "diagram.png", { type: "image/png" })

/** Lo mínimo que axios.isAxiosError reconoce, con la respuesta del servidor */
function httpError(status: number, data: unknown = {}) {
  return Object.assign(new Error("Request failed"), { isAxiosError: true, response: { status, data } })
}

describe("uploadRichTextImage", () => {
  it("sends the file as multipart and returns the https URL", async () => {
    post.mockResolvedValue({ data: { url: "https://cdn.example.com/images/abc.png" } })
    const progress = vi.fn()

    const result = await uploadRichTextImage(file, { onProgress: progress })

    expect(result).toEqual({ src: "https://cdn.example.com/images/abc.png" })
    const [url, body, config] = post.mock.calls.at(-1)!
    expect(url).toBe(RICH_TEXT_IMAGE_ENDPOINT)
    expect((body as FormData).get("file")).toBeInstanceOf(File)
    config.onUploadProgress({ loaded: 50, total: 200 })
    expect(progress).toHaveBeenCalledWith(25)
  })

  it("also accepts the URL wrapped in data", async () => {
    post.mockResolvedValue({ data: { data: { url: "https://cdn.example.com/x.webp" } } })
    await expect(uploadRichTextImage(file, {})).resolves.toEqual({ src: "https://cdn.example.com/x.webp" })
  })

  it("rejects a response without an https URL", async () => {
    post.mockResolvedValue({ data: { url: "http://insecure.example.com/x.png" } })
    await expect(uploadRichTextImage(file, {})).rejects.toThrow("valid image URL")
  })

  it("explains when the endpoint doesn't exist yet", async () => {
    post.mockImplementation(async () => {
      throw httpError(404)
    })
    let message = ""
    try {
      await uploadRichTextImage(file, {})
    } catch (error) {
      message = (error as Error).message
    }
    expect(message).toBe("Image upload isn't available on the server yet.")
  })

  it("shows the server's message when it sends one", async () => {
    post.mockImplementation(async () => {
      throw httpError(400, { message: "Unsupported image" })
    })
    let message = ""
    try {
      await uploadRichTextImage(file, {})
    } catch (error) {
      message = (error as Error).message
    }
    expect(message).toBe("Unsupported image")
  })

  it("hides Spring's NoResourceFoundException when the endpoint isn't deployed (500)", async () => {
    post.mockImplementation(async () => {
      throw httpError(500, {
        message:
          "No static resource files/images. On ResourceHttpRequestHandler.java LINE 585 org.springframework.web.servlet.resource.NoResourceFoundException",
      })
    })
    await expect(uploadRichTextImage(file, {})).rejects.toThrow("Image upload isn't available on the server yet.")
  })

  it("never shows a Java exception to the user", async () => {
    post.mockImplementation(async () => {
      throw httpError(500, { message: "NullPointerException at FileService.java LINE 12" })
    })
    await expect(uploadRichTextImage(file, {})).rejects.toThrow("The server couldn't save the image. Try again in a moment.")
  })
})
