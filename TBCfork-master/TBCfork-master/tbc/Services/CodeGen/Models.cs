using System.Collections.Generic;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace tbc.Services.CodeGen
{
    public class FlowSchema
    {
        [JsonProperty("nodes")] public List<Node> Nodes { get; set; } = new();
        [JsonProperty("edges")] public List<Edge> Edges { get; set; } = new();
    }

    public class Node
    {
        [JsonProperty("id")] public string Id { get; set; } = "";
        [JsonProperty("type")] public string Type { get; set; } = "";
        [JsonProperty("data")] public JObject Data { get; set; } = new();
    }

    public class Edge
    {
        [JsonProperty("source")] public string Source { get; set; } = "";
        [JsonProperty("target")] public string Target { get; set; } = "";
    }

    internal class TemplateLink
    {
        public string ParentVar { get; }
        public string ChildVar { get; }
        public TemplateLink(string parentVar, string childVar) { ParentVar = parentVar; ChildVar = childVar; }
    }

    internal class TemplateCommand
    {
        public string CommandText { get; }
        public string NodeVar { get; }
        public TemplateCommand(string cmd, string varName) { CommandText = cmd; NodeVar = varName; }
    }

    internal class TemplateNode
    {
        public string Id { get; }
        public string Type { get; }
        public string VarName { get; }
        public string ConstructorArgs { get; set; }
        public bool HasLogUsage { get; } public bool LogUsage { get; }
        public bool HasNotifyAdmin { get; } public bool NotifyAdmin { get; }
        public bool HasSaveToDb { get; } public bool SaveToDb { get; }
        public bool HasDelete { get; } public bool DeleteAfter { get; }
        public bool HasDuration { get; } public int DurationSeconds { get; }
        public bool HasColumnLayout { get; } public bool ColumnLayout { get; }
        public List<(string Label, string VarName)> Buttons { get; } = new();

        public TemplateNode(Node n)
        {
            Id = n.Id; Type = n.Type;
            VarName = char.ToLower(Type[0]) + Type.Substring(1) + Id;
            var data = (JObject)n.Data;
            HasLogUsage = data.ContainsKey("logUsage"); LogUsage = data["logUsage"]?.Value<bool>() ?? false;
            HasNotifyAdmin = data.ContainsKey("notifyAdmin"); NotifyAdmin = data["notifyAdmin"]?.Value<bool>() ?? false;
            HasSaveToDb = data.ContainsKey("saveToDb"); SaveToDb = data["saveToDb"]?.Value<bool>() ?? false;
            HasDelete = data.ContainsKey("delete"); DeleteAfter = data["delete"]?.Value<bool>() ?? false;
            HasDuration = data.ContainsKey("duration");
            DurationSeconds = int.TryParse(data["duration"]?.Value<string>(), out var dsec) ? dsec : 0;
            HasColumnLayout = data.ContainsKey("ColumnLayout"); ColumnLayout = data["ColumnLayout"]?.Value<bool>() ?? false;

            var t = (data["label"]?.Value<string>() ?? "");
            var cmd = (data["command"]?.Value<string>() ?? "");
            var durStr = data["duration"]?.Value<string>() ?? data["label"]?.Value<string>() ?? "0";

            ConstructorArgs = Type switch
            {
                "StartNode" => $"\"{Escape(cmd)}\"",
                "TextNode" => $"\"{Escape(t)}\"",
                "DelayNode" => int.TryParse(durStr, out var sec) ? sec.ToString() : "0",
                "ButtonNode" => $"\"{Escape(t)}\"",
                "ActionNode" => $"\"{Escape(t)}\", new List<(string, INode?)>()",
                "QuestionNode" => $"\"{Escape(t)}\"",
                "KeywordFilterNode" => $"\"{Escape(data["keywords"]?.Value<string>() ?? "")}\"",
                _ => "",
            };
        }

        private static string Escape(string s)
            => s.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", "").Replace("\n", "\\n");
    }
}
