import os

import httpx2

MODEL = "openai/gpt-oss-120b"
URL = "https://openrouter.ai/api/v1/chat/completions"


class OpenRouterError(Exception):
    pass


def complete(messages: list[dict[str, str]], *, schema: dict | None = None) -> str:
    key = os.getenv("OPENROUTER_API_KEY", "").strip()
    if not key:
        raise OpenRouterError("OPENROUTER_API_KEY is missing.")

    payload = {"model": MODEL, "messages": messages}
    if schema is not None:
        payload["provider"] = {"require_parameters": True}
        payload["response_format"] = {
            "type": "json_schema",
            "json_schema": {"name": "board_reply", "strict": True, "schema": schema},
        }
    try:
        response = httpx2.post(
            URL,
            headers={"Authorization": f"Bearer {key}"},
            json=payload,
            timeout=30,
        )
        response.raise_for_status()
    except httpx2.TimeoutException:
        raise OpenRouterError("OpenRouter timed out.") from None
    except httpx2.HTTPStatusError as error:
        raise OpenRouterError(f"OpenRouter returned HTTP {error.response.status_code}.") from None
    except httpx2.RequestError:
        raise OpenRouterError("Could not reach OpenRouter.") from None

    try:
        content = response.json()["choices"][0]["message"]["content"]
    except (ValueError, KeyError, IndexError, TypeError):
        raise OpenRouterError("Invalid OpenRouter response.") from None
    if not isinstance(content, str) or not content.strip():
        raise OpenRouterError("OpenRouter returned no text.")
    return content.strip()


if __name__ == "__main__":
    try:
        answer = complete([{"role": "user", "content": "What is 2+2? Reply with just the number."}])
    except OpenRouterError as error:
        raise SystemExit(str(error)) from None
    if answer != "4":
        raise SystemExit("OpenRouter check failed. Expected 4.")
    print(f"{MODEL} answered 2+2 with 4.")
