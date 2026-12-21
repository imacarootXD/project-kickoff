export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      beliefs: {
        Row: {
          concept_id: string
          created_at: string
          id: string
          last_reinforced_at: string
          session_id: string
          statement: string
          status: string
          strength: number
          subject_key: string
          topic_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          concept_id: string
          created_at?: string
          id?: string
          last_reinforced_at?: string
          session_id: string
          statement: string
          status: string
          strength?: number
          subject_key: string
          topic_key: string
          user_id?: string
        }
        Update: {
          concept_id?: string
          created_at?: string
          id?: string
          last_reinforced_at?: string
          session_id?: string
          statement?: string
          status?: string
          strength?: number
          subject_key?: string
          topic_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "beliefs_concept_id_fkey"
            columns: ["concept_id"]
            isOneToOne: false
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beliefs_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      concept_links: {
        Row: {
          created_at: string
          from_id: string
          id: string
          session_id: string
          strength: number
          to_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          from_id: string
          id?: string
          session_id: string
          strength?: number
          to_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          from_id?: string
          id?: string
          session_id?: string
          strength?: number
          to_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "concept_links_from_id_fkey"
            columns: ["from_id"]
            isOneToOne: false
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "concept_links_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "concept_links_to_id_fkey"
            columns: ["to_id"]
            isOneToOne: false
            referencedRelation: "concepts"
            referencedColumns: ["id"]
          },
        ]
      }
      concepts: {
        Row: {
          created_at: string
          id: string
          label: string
          label_key: string
          subject: string
          subject_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          label_key: string
          subject: string
          subject_key: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          label_key?: string
          subject?: string
          subject_key?: string
          user_id?: string
        }
        Relationships: []
      }
      exams: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          id: string
          score: number
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          created_at?: string
          id?: string
          score: number
          session_id: string
          user_id?: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          id?: string
          score?: number
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exams_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      live_alerts: {
        Row: {
          confidence: number
          created_at: string
          description: string
          id: string
          quote: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          confidence: number
          created_at?: string
          description: string
          id?: string
          quote: string
          session_id: string
          user_id?: string
        }
        Update: {
          confidence?: number
          created_at?: string
          description?: string
          id?: string
          quote?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_alerts_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          coach_note: string | null
          concepts_mentioned: string[]
          confusion: number | null
          content: string
          created_at: string
          id: string
          role: string
          session_id: string
          user_id: string
          whiteboard_note: string | null
        }
        ComputedFields: never
        Insert: {
          coach_note?: string | null
          concepts_mentioned?: string[]
          confusion?: number | null
          content: string
          created_at?: string
          id?: string
          role: string
          session_id: string
          user_id?: string
          whiteboard_note?: string | null
        }
        Update: {
          coach_note?: string | null
          concepts_mentioned?: string[]
          confusion?: number | null
          content?: string
          created_at?: string
          id?: string
          role?: string
          session_id?: string
          user_id?: string
          whiteboard_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          id: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          created_at?: string
          id?: string
          session_id: string
          user_id?: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          id?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      session_notes: {
        Row: {
          char_count: number
          content: string
          created_at: string
          id: string
          name: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          char_count?: number
          content: string
          created_at?: string
          id?: string
          name: string
          session_id: string
          user_id?: string
        }
        Update: {
          char_count?: number
          content?: string
          created_at?: string
          id?: string
          name?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_notes_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          created_at: string
          finished_at: string | null
          id: string
          input_tokens: number
          output_tokens: number
          persona_id: string
          personality: string
          prior_knowledge: string
          status: string
          subject: string
          subject_key: string
          summarised_count: number
          summary: string
          topic: string
          topic_key: string
          turn_count: number
          updated_at: string
          user_id: string
          whiteboards_used: number
          year_group: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          finished_at?: string | null
          id?: string
          input_tokens?: number
          output_tokens?: number
          persona_id?: string
          personality?: string
          prior_knowledge?: string
          status?: string
          subject: string
          subject_key: string
          summarised_count?: number
          summary?: string
          topic: string
          topic_key: string
          turn_count?: number
          updated_at?: string
          user_id?: string
          whiteboards_used?: number
          year_group: string
        }
        Update: {
          created_at?: string
          finished_at?: string | null
          id?: string
          input_tokens?: number
          output_tokens?: number
          persona_id?: string
          personality?: string
          prior_knowledge?: string
          status?: string
          subject?: string
          subject_key?: string
          summarised_count?: number
          summary?: string
          topic?: string
          topic_key?: string
          turn_count?: number
          updated_at?: string
          user_id?: string
          whiteboards_used?: number
          year_group?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessions_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "student_personas"
            referencedColumns: ["id"]
          },
        ]
      }
      student_personas: {
        Row: {
          created_at: string
          description: string
          id: string
          is_default: boolean
          key: string
          name: string
          prior_knowledge: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          is_default?: boolean
          key: string
          name: string
          prior_knowledge: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_default?: boolean
          key?: string
          name?: string
          prior_knowledge?: string
        }
        Relationships: []
      }
    }
    Views: {
      topic_progress: {
        Row: {
          finished_count: number | null
          last_session_at: string | null
          session_count: number | null
          subject: string | null
          subject_key: string | null
          topic: string | null
          topic_key: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      complete_study_session: {
        Args: {
          p_input_tokens: number
          p_output_tokens: number
          p_report: Json
          p_session_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
