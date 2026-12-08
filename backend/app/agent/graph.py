from typing import Optional
from langgraph.graph import END, START, StateGraph
from backend.app.agent.nodes import (
    AssistantGraphState,
    node_aggregate_evidence,
    node_classify_intent,
    node_execute_ml_tools,
    node_format_response,
    node_generate_answer,
    node_identify_project,
    node_retrieve_database,
    node_retrieve_documents,
    node_validate_citations,
    node_validate_input,
)


def _route_after_validation(state: AssistantGraphState) -> str:
    return "format_response" if state.get("validation_error") else "classify_intent"


def _route_after_project_id(state: AssistantGraphState) -> str:
    if state.get("needs_db"):
        return "retrieve_database"
    if state.get("needs_docs"):
        return "retrieve_documents"
    if state.get("needs_ml"):
        return "execute_ml_tools"
    return "aggregate_evidence"


def _route_after_db(state: AssistantGraphState) -> str:
    if state.get("needs_docs"):
        return "retrieve_documents"
    if state.get("needs_ml"):
        return "execute_ml_tools"
    return "aggregate_evidence"


def _route_after_docs(state: AssistantGraphState) -> str:
    if state.get("needs_ml"):
        return "execute_ml_tools"
    return "aggregate_evidence"


def _build_workflow(include_generation: bool = True):
    """Construct and compile the LangGraph StateGraph for PAIMANA Hybrid Agentic RAG."""
    workflow = StateGraph(AssistantGraphState)

    workflow.add_node("validate_input", node_validate_input)
    workflow.add_node("classify_intent", node_classify_intent)
    workflow.add_node("identify_project", node_identify_project)
    workflow.add_node("retrieve_database", node_retrieve_database)
    workflow.add_node("retrieve_documents", node_retrieve_documents)
    workflow.add_node("execute_ml_tools", node_execute_ml_tools)
    workflow.add_node("aggregate_evidence", node_aggregate_evidence)
    if include_generation:
        workflow.add_node("generate_answer", node_generate_answer)
    workflow.add_node("validate_citations", node_validate_citations)
    workflow.add_node("format_response", node_format_response)

    workflow.add_edge(START, "validate_input")
    workflow.add_conditional_edges(
        "validate_input",
        _route_after_validation,
        {
            "format_response": "format_response",
            "classify_intent": "classify_intent",
        },
    )
    workflow.add_edge("classify_intent", "identify_project")
    workflow.add_conditional_edges(
        "identify_project",
        _route_after_project_id,
        {
            "retrieve_database": "retrieve_database",
            "retrieve_documents": "retrieve_documents",
            "execute_ml_tools": "execute_ml_tools",
            "aggregate_evidence": "aggregate_evidence",
        },
    )
    workflow.add_conditional_edges(
        "retrieve_database",
        _route_after_db,
        {
            "retrieve_documents": "retrieve_documents",
            "execute_ml_tools": "execute_ml_tools",
            "aggregate_evidence": "aggregate_evidence",
        },
    )
    workflow.add_conditional_edges(
        "retrieve_documents",
        _route_after_docs,
        {
            "execute_ml_tools": "execute_ml_tools",
            "aggregate_evidence": "aggregate_evidence",
        },
    )
    workflow.add_edge("execute_ml_tools", "aggregate_evidence")
    if include_generation:
        workflow.add_edge("aggregate_evidence", "generate_answer")
        workflow.add_edge("generate_answer", "validate_citations")
    else:
        workflow.add_edge("aggregate_evidence", "validate_citations")
    workflow.add_edge("validate_citations", "format_response")
    workflow.add_edge("format_response", END)

    return workflow.compile()


def build_assistant_graph():
    return _build_workflow(include_generation=True)


def build_retrieval_graph():
    return _build_workflow(include_generation=False)


_COMPILED_GRAPH = None
_COMPILED_RETRIEVAL_GRAPH = None


def get_assistant_graph():
    global _COMPILED_GRAPH
    if _COMPILED_GRAPH is None:
        _COMPILED_GRAPH = build_assistant_graph()
    return _COMPILED_GRAPH


def get_retrieval_graph():
    global _COMPILED_RETRIEVAL_GRAPH
    if _COMPILED_RETRIEVAL_GRAPH is None:
        _COMPILED_RETRIEVAL_GRAPH = build_retrieval_graph()
    return _COMPILED_RETRIEVAL_GRAPH
