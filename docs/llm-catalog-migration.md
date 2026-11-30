# Update the Logicle model catalog

Logicle stores the backend ID and model ID on each assistant version. A chat uses the assistant's published version on its next turn. This release keeps existing IDs and their routed names and adds nine recommended choices. Existing chats and assistants require no database migration.

## Recommended models

| Provider         | Models                                                     | Suggested use, in order                                         |
| ---------------- | ---------------------------------------------------------- | --------------------------------------------------------------- |
| OpenAI           | `gpt-6-luna`, `gpt-6.1-terra`, `gpt-6.2-sol`               | High volume, everyday work, demanding coding and reasoning      |
| Anthropic        | `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-opus-5-5` | Economical tasks, general use, advanced reasoning               |
| Google AI Studio | `gemini-4-hydrogen`, `gemini-4-argon`, `gemini-4-neon`     | Everyday work, efficient reasoning, demanding engineering tasks |

These choices are available through Logicle Cloud and the corresponding direct providers. Existing Vertex and Sonar entries remain available in the obsolete group. Sol 6.1 and Gemini 3.8 Flash also remain selectable for installations that used the earlier catalog.

OpenAI uses Responses. Claude 5.5 uses adaptive thinking and automatic tool selection. Gemini 4 uses thinking levels and the synchronous output limit. The catalog advertises image and PDF input and function calling. The application and proxy can impose lower output limits. [OpenAI models](https://developers.openai.com/api/docs/models) · [Anthropic models](https://platform.claude.com/docs/en/models/overview) · [Gemini models](https://aistudio.google.com/docs/models)

## Compatibility with existing assistants

Older catalog entries remain selectable in the obsolete group. A Cloud backend controls which model serves a saved alias. Direct provider connections use the catalog’s known retirement dates.

Installations that set `PROVISION_MODELS_PATH` load their own catalog. To offer the new models in those installations, add them to that catalog.

If you return to an earlier catalog, an assistant may reference a model that the catalog lacks. Open the assistant editor, select an available model, and publish the change. Existing chats use that selection on their next turn.
