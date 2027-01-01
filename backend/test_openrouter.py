from unittest.mock import Mock

import httpx2
import pytest

from openrouter import OpenRouterError, complete

messages = [{"role": "user", "content": "What is 2+2?"}]
request = httpx2.Request("POST", "https://openrouter.ai/api/v1/chat/completions")


@pytest.fixture
def post(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    mock = Mock()
    monkeypatch.setattr(httpx2, "post", mock)
    return mock


def test_completion(post):
    post.return_value = httpx2.Response(
        200,
        request=request,
        json={"choices": [{"message": {"content": "4\n"}}]},
    )
    assert complete(messages) == "4"
    post.assert_called_once_with(
        "https://openrouter.ai/api/v1/chat/completions",
        headers={"Authorization": "Bearer test-key"},
        json={"model": "openai/gpt-oss-120b", "messages": messages},
        timeout=30,
    )


def test_missing_key_skips_request(post, monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY")
    with pytest.raises(OpenRouterError, match="missing"):
        complete(messages)
    post.assert_not_called()


def test_structured_completion_requires_schema_support(post):
    post.return_value = httpx2.Response(
        200, request=request, json={"choices": [{"message": {"content": "{}"}}]}
    )
    schema = {"type": "object"}
    complete(messages, schema=schema)
    payload = post.call_args.kwargs["json"]
    assert payload["provider"]["require_parameters"]
    assert payload["response_format"] == {
        "type": "json_schema",
        "json_schema": {"name": "board_reply", "strict": True, "schema": schema},
    }


@pytest.mark.parametrize("status", [401, 429, 503])
def test_provider_error_hides_response(post, status):
    post.return_value = httpx2.Response(status, request=request, text="test-key")
    with pytest.raises(OpenRouterError) as error:
        complete(messages)
    assert str(error.value) == f"OpenRouter returned HTTP {status}."


@pytest.mark.parametrize(
    ("failure", "message"),
    [
        (httpx2.ReadTimeout("test-key"), "OpenRouter timed out."),
        (httpx2.ConnectError("test-key"), "Could not reach OpenRouter."),
    ],
)
def test_request_failures(post, failure, message):
    post.side_effect = failure
    with pytest.raises(OpenRouterError) as error:
        complete(messages)
    assert str(error.value) == message


@pytest.mark.parametrize(
    "body",
    [
        "not JSON",
        '{"error": {"message": "test-key"}}',
        '{"choices": []}',
        '{"choices": [{"message": {"content": null}}]}',
    ],
)
def test_unusable_reply(post, body):
    post.return_value = httpx2.Response(200, request=request, text=body)
    with pytest.raises(OpenRouterError) as error:
        complete(messages)
    assert "test-key" not in str(error.value)
