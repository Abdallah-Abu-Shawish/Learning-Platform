export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      ai_feature_costs: {
        Row: {
          cost_points: number;
          created_at: string;
          feature_code: string;
          is_active: boolean;
          title_ar: string;
          updated_at: string;
        };
        Insert: {
          cost_points: number;
          created_at?: string;
          feature_code: string;
          is_active?: boolean;
          title_ar: string;
          updated_at?: string;
        };
        Update: {
          cost_points?: number;
          created_at?: string;
          feature_code?: string;
          is_active?: boolean;
          title_ar?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      badges: {
        Row: {
          code: string;
          color: string;
          created_at: string;
          description: string;
          icon: string;
          id: string;
          points: number;
          title: string;
        };
        Insert: {
          code: string;
          color?: string;
          created_at?: string;
          description?: string;
          icon?: string;
          id?: string;
          points?: number;
          title: string;
        };
        Update: {
          code?: string;
          color?: string;
          created_at?: string;
          description?: string;
          icon?: string;
          id?: string;
          points?: number;
          title?: string;
        };
        Relationships: [];
      };
      curriculum_books: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          book_part: string;
          created_at: string;
          curriculum_year: string;
          description: string;
          id: string;
          import_status: string;
          is_published: boolean;
          lesson_type: string;
          notes: string;
          published_at: string | null;
          review_structure: Json;
          sort_order: number;
          source_name: string;
          source_file_id: string | null;
          subject_id: string;
          title_ar: string;
          unit_type: string;
          updated_at: string;
        };
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          book_part?: string;
          created_at?: string;
          curriculum_year?: string;
          description?: string;
          id?: string;
          import_status?: string;
          is_published?: boolean;
          lesson_type?: string;
          notes?: string;
          published_at?: string | null;
          review_structure?: Json;
          sort_order?: number;
          source_name?: string;
          source_file_id?: string | null;
          subject_id: string;
          title_ar: string;
          unit_type?: string;
          updated_at?: string;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          book_part?: string;
          created_at?: string;
          curriculum_year?: string;
          description?: string;
          id?: string;
          import_status?: string;
          is_published?: boolean;
          lesson_type?: string;
          notes?: string;
          published_at?: string | null;
          review_structure?: Json;
          sort_order?: number;
          source_name?: string;
          source_file_id?: string | null;
          subject_id?: string;
          title_ar?: string;
          unit_type?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      curriculum_book_pages: {
        Row: {
          book_id: string | null;
          ai_interpreted_content: Json;
          cleaned_text: string;
          created_at: string;
          extraction_confidence: number;
          extraction_status: string;
          final_approved_content: Json;
          id: string;
          image_data_url: string | null;
          image_storage_path: string | null;
          is_deleted: boolean;
          needs_manual_review: boolean;
          page_number: number;
          page_type: string;
          quality_flags: Json;
          raw_text: string;
          source_file_id: string;
          student_facing_text: string;
          updated_at: string;
        };
        Insert: {
          book_id?: string | null;
          ai_interpreted_content?: Json;
          cleaned_text?: string;
          created_at?: string;
          extraction_confidence?: number;
          extraction_status?: string;
          final_approved_content?: Json;
          id?: string;
          image_data_url?: string | null;
          image_storage_path?: string | null;
          is_deleted?: boolean;
          needs_manual_review?: boolean;
          page_number: number;
          page_type?: string;
          quality_flags?: Json;
          raw_text?: string;
          source_file_id: string;
          student_facing_text?: string;
          updated_at?: string;
        };
        Update: {
          book_id?: string | null;
          ai_interpreted_content?: Json;
          cleaned_text?: string;
          created_at?: string;
          extraction_confidence?: number;
          extraction_status?: string;
          final_approved_content?: Json;
          id?: string;
          image_data_url?: string | null;
          image_storage_path?: string | null;
          is_deleted?: boolean;
          needs_manual_review?: boolean;
          page_number?: number;
          page_type?: string;
          quality_flags?: Json;
          raw_text?: string;
          source_file_id?: string;
          student_facing_text?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      curriculum_grades: {
        Row: {
          code: string;
          created_at: string;
          id: string;
          is_active: boolean;
          name_ar: string;
          sort_order: number;
        };
        Insert: {
          code: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name_ar: string;
          sort_order: number;
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name_ar?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      curriculum_lessons: {
        Row: {
          activities: Json;
          approved_at: string | null;
          assets: Json;
          classified_content: Json;
          cleaned_explanation_text: string;
          common_mistakes: Json;
          created_at: string;
          difficulty_level: string;
          estimated_duration_minutes: number;
          examples: Json;
          exercises: Json;
          id: string;
          is_approved: boolean;
          is_published: boolean;
          key_points: Json;
          lesson_type: string;
          page_end: number | null;
          page_start: number | null;
          quality_flags: Json;
          revision_text: string;
          sort_order: number;
          source_file_id: string | null;
          source_quality_status: string;
          source_references: Json;
          student_explanation: string;
          student_intro: string;
          summary: string;
          teacher_notes: string;
          title_ar: string;
          unit_id: string;
          updated_at: string;
        };
        Insert: {
          activities?: Json;
          approved_at?: string | null;
          assets?: Json;
          classified_content?: Json;
          cleaned_explanation_text?: string;
          common_mistakes?: Json;
          created_at?: string;
          difficulty_level?: string;
          estimated_duration_minutes?: number;
          examples?: Json;
          exercises?: Json;
          id?: string;
          is_approved?: boolean;
          is_published?: boolean;
          key_points?: Json;
          lesson_type?: string;
          page_end?: number | null;
          page_start?: number | null;
          quality_flags?: Json;
          revision_text?: string;
          sort_order?: number;
          source_file_id?: string | null;
          source_quality_status?: string;
          source_references?: Json;
          student_explanation?: string;
          student_intro?: string;
          summary?: string;
          teacher_notes?: string;
          title_ar: string;
          unit_id: string;
          updated_at?: string;
        };
        Update: {
          activities?: Json;
          approved_at?: string | null;
          assets?: Json;
          classified_content?: Json;
          cleaned_explanation_text?: string;
          common_mistakes?: Json;
          created_at?: string;
          difficulty_level?: string;
          estimated_duration_minutes?: number;
          examples?: Json;
          exercises?: Json;
          id?: string;
          is_approved?: boolean;
          is_published?: boolean;
          key_points?: Json;
          lesson_type?: string;
          page_end?: number | null;
          page_start?: number | null;
          quality_flags?: Json;
          revision_text?: string;
          sort_order?: number;
          source_file_id?: string | null;
          source_quality_status?: string;
          source_references?: Json;
          student_explanation?: string;
          student_intro?: string;
          summary?: string;
          teacher_notes?: string;
          title_ar?: string;
          unit_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      curriculum_lesson_assets: {
        Row: {
          asset_type: string;
          created_at: string;
          id: string;
          image_data_url: string | null;
          lesson_id: string | null;
          lesson_part_id: string | null;
          page_id: string | null;
          page_number: number | null;
          sort_order: number;
          storage_path: string | null;
          title_ar: string;
          updated_at: string;
        };
        Insert: {
          asset_type?: string;
          created_at?: string;
          id?: string;
          image_data_url?: string | null;
          lesson_id?: string | null;
          lesson_part_id?: string | null;
          page_id?: string | null;
          page_number?: number | null;
          sort_order?: number;
          storage_path?: string | null;
          title_ar?: string;
          updated_at?: string;
        };
        Update: {
          asset_type?: string;
          created_at?: string;
          id?: string;
          image_data_url?: string | null;
          lesson_id?: string | null;
          lesson_part_id?: string | null;
          page_id?: string | null;
          page_number?: number | null;
          sort_order?: number;
          storage_path?: string | null;
          title_ar?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      curriculum_source_files: {
        Row: {
          book_id: string | null;
          cleaned_extracted_text: string;
          created_at: string;
          extracted_text: string;
          extraction_confidence: number;
          extraction_error: string | null;
          extraction_status: string;
          file_name: string;
          file_size_bytes: number | null;
          grade_id: string | null;
          id: string;
          import_status: string;
          lesson_id: string | null;
          mime_type: string | null;
          page_count: number;
          public_url: string | null;
          raw_extracted_text: string;
          review_notes: string;
          semester: number | null;
          source_type: string;
          source_label: string;
          storage_bucket: string;
          storage_path: string | null;
          subject_id: string | null;
          suggested_structure: Json;
          track_id: string | null;
          unit_id: string | null;
          updated_at: string;
          uploaded_by: string | null;
        };
        Insert: {
          book_id?: string | null;
          cleaned_extracted_text?: string;
          created_at?: string;
          extracted_text?: string;
          extraction_confidence?: number;
          extraction_error?: string | null;
          extraction_status?: string;
          file_name: string;
          file_size_bytes?: number | null;
          grade_id?: string | null;
          id?: string;
          import_status?: string;
          lesson_id?: string | null;
          mime_type?: string | null;
          page_count?: number;
          public_url?: string | null;
          raw_extracted_text?: string;
          review_notes?: string;
          semester?: number | null;
          source_type?: string;
          source_label?: string;
          storage_bucket?: string;
          storage_path?: string | null;
          subject_id?: string | null;
          suggested_structure?: Json;
          track_id?: string | null;
          unit_id?: string | null;
          updated_at?: string;
          uploaded_by?: string | null;
        };
        Update: {
          book_id?: string | null;
          cleaned_extracted_text?: string;
          created_at?: string;
          extracted_text?: string;
          extraction_confidence?: number;
          extraction_error?: string | null;
          extraction_status?: string;
          file_name?: string;
          file_size_bytes?: number | null;
          grade_id?: string | null;
          id?: string;
          import_status?: string;
          lesson_id?: string | null;
          mime_type?: string | null;
          page_count?: number;
          public_url?: string | null;
          raw_extracted_text?: string;
          review_notes?: string;
          semester?: number | null;
          source_type?: string;
          source_label?: string;
          storage_bucket?: string;
          storage_path?: string | null;
          subject_id?: string | null;
          suggested_structure?: Json;
          track_id?: string | null;
          unit_id?: string | null;
          updated_at?: string;
          uploaded_by?: string | null;
        };
        Relationships: [];
      };
      curriculum_subjects: {
        Row: {
          code: string | null;
          created_at: string;
          grade_id: string;
          id: string;
          is_active: boolean;
          name_ar: string;
          semester: number;
          sort_order: number;
          track_id: string | null;
          updated_at: string;
        };
        Insert: {
          code?: string | null;
          created_at?: string;
          grade_id: string;
          id?: string;
          is_active?: boolean;
          name_ar: string;
          semester: number;
          sort_order?: number;
          track_id?: string | null;
          updated_at?: string;
        };
        Update: {
          code?: string | null;
          created_at?: string;
          grade_id?: string;
          id?: string;
          is_active?: boolean;
          name_ar?: string;
          semester?: number;
          sort_order?: number;
          track_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      curriculum_tracks: {
        Row: {
          code: string;
          created_at: string;
          grade_id: string;
          id: string;
          is_active: boolean;
          name_ar: string;
          sort_order: number;
        };
        Insert: {
          code: string;
          created_at?: string;
          grade_id: string;
          id?: string;
          is_active?: boolean;
          name_ar: string;
          sort_order?: number;
        };
        Update: {
          code?: string;
          created_at?: string;
          grade_id?: string;
          id?: string;
          is_active?: boolean;
          name_ar?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      curriculum_units: {
        Row: {
          approved_at: string | null;
          book_id: string;
          created_at: string;
          id: string;
          is_approved: boolean;
          page_end: number | null;
          page_start: number | null;
          sort_order: number;
          source_file_id: string | null;
          source_references: Json;
          title_ar: string;
          unit_type: string;
          updated_at: string;
        };
        Insert: {
          approved_at?: string | null;
          book_id: string;
          created_at?: string;
          id?: string;
          is_approved?: boolean;
          page_end?: number | null;
          page_start?: number | null;
          sort_order?: number;
          source_file_id?: string | null;
          source_references?: Json;
          title_ar: string;
          unit_type?: string;
          updated_at?: string;
        };
        Update: {
          approved_at?: string | null;
          book_id?: string;
          created_at?: string;
          id?: string;
          is_approved?: boolean;
          page_end?: number | null;
          page_start?: number | null;
          sort_order?: number;
          source_file_id?: string | null;
          source_references?: Json;
          title_ar?: string;
          unit_type?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      courses: {
        Row: {
          cover_tone: string;
          created_at: string;
          description: string;
          id: string;
          is_published: boolean;
          level_label: string;
          teacher_id: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          cover_tone?: string;
          created_at?: string;
          description?: string;
          id?: string;
          is_published?: boolean;
          level_label?: string;
          teacher_id: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          cover_tone?: string;
          created_at?: string;
          description?: string;
          id?: string;
          is_published?: boolean;
          level_label?: string;
          teacher_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      flashcard_reviews: {
        Row: {
          due_at: string;
          ease: number;
          flashcard_id: string;
          id: string;
          interval_days: number;
          last_quality: number;
          review_count: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          due_at?: string;
          ease?: number;
          flashcard_id: string;
          id?: string;
          interval_days?: number;
          last_quality?: number;
          review_count?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          due_at?: string;
          ease?: number;
          flashcard_id?: string;
          id?: string;
          interval_days?: number;
          last_quality?: number;
          review_count?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      flashcards: {
        Row: {
          back: string;
          created_at: string;
          created_by: string;
          front: string;
          hint: string;
          id: string;
          is_ai_generated: boolean;
          lesson_id: string;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          back: string;
          created_at?: string;
          created_by: string;
          front: string;
          hint?: string;
          id?: string;
          is_ai_generated?: boolean;
          lesson_id: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          back?: string;
          created_at?: string;
          created_by?: string;
          front?: string;
          hint?: string;
          id?: string;
          is_ai_generated?: boolean;
          lesson_id?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      generated_ai_outputs: {
        Row: {
          cost_points: number;
          created_at: string;
          curriculum_lesson_id: string | null;
          feature_code: string;
          id: string;
          lesson_id: string | null;
          lesson_part_id: string | null;
          output_json: Json;
          output_text: string;
          prompt_hash: string | null;
          source_book_id: string | null;
          source_file_id: string | null;
          source_pages: Json;
          source_unit_id: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          cost_points?: number;
          created_at?: string;
          curriculum_lesson_id?: string | null;
          feature_code: string;
          id?: string;
          lesson_id?: string | null;
          lesson_part_id?: string | null;
          output_json?: Json;
          output_text?: string;
          prompt_hash?: string | null;
          source_book_id?: string | null;
          source_file_id?: string | null;
          source_pages?: Json;
          source_unit_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          cost_points?: number;
          created_at?: string;
          curriculum_lesson_id?: string | null;
          feature_code?: string;
          id?: string;
          lesson_id?: string | null;
          lesson_part_id?: string | null;
          output_json?: Json;
          output_text?: string;
          prompt_hash?: string | null;
          source_book_id?: string | null;
          source_file_id?: string | null;
          source_pages?: Json;
          source_unit_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      leaderboard_snapshots: {
        Row: {
          created_at: string;
          entries: Json;
          generated_at: string;
          grade_id: string | null;
          id: string;
          scope: string;
          semester: number | null;
        };
        Insert: {
          created_at?: string;
          entries?: Json;
          generated_at?: string;
          grade_id?: string | null;
          id?: string;
          scope?: string;
          semester?: number | null;
        };
        Update: {
          created_at?: string;
          entries?: Json;
          generated_at?: string;
          grade_id?: string | null;
          id?: string;
          scope?: string;
          semester?: number | null;
        };
        Relationships: [];
      };
      lesson_parts: {
        Row: {
          activities: Json;
          chunk_index: number;
          content_text: string;
          created_at: string;
          examples: Json;
          exercises: Json;
          id: string;
          images: Json;
          lesson_id: string;
          page_end: number | null;
          page_start: number | null;
          sort_order: number;
          source_file_id: string | null;
          source_references: Json;
          title_ar: string;
          updated_at: string;
          word_count: number;
        };
        Insert: {
          activities?: Json;
          chunk_index?: number;
          content_text?: string;
          created_at?: string;
          examples?: Json;
          exercises?: Json;
          id?: string;
          images?: Json;
          lesson_id: string;
          page_end?: number | null;
          page_start?: number | null;
          sort_order?: number;
          source_file_id?: string | null;
          source_references?: Json;
          title_ar: string;
          updated_at?: string;
          word_count?: number;
        };
        Update: {
          activities?: Json;
          chunk_index?: number;
          content_text?: string;
          created_at?: string;
          examples?: Json;
          exercises?: Json;
          id?: string;
          images?: Json;
          lesson_id?: string;
          page_end?: number | null;
          page_start?: number | null;
          sort_order?: number;
          source_file_id?: string | null;
          source_references?: Json;
          title_ar?: string;
          updated_at?: string;
          word_count?: number;
        };
        Relationships: [];
      };
      lesson_audio: {
        Row: {
          audio_url: string | null;
          created_at: string;
          created_by: string;
          id: string;
          lesson_id: string;
          script: string;
          updated_at: string;
        };
        Insert: {
          audio_url?: string | null;
          created_at?: string;
          created_by: string;
          id?: string;
          lesson_id: string;
          script?: string;
          updated_at?: string;
        };
        Update: {
          audio_url?: string | null;
          created_at?: string;
          created_by?: string;
          id?: string;
          lesson_id?: string;
          script?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      lesson_chat_messages: {
        Row: {
          chat_id: string;
          content: string;
          created_at: string;
          id: string;
          role: string;
        };
        Insert: {
          chat_id: string;
          content: string;
          created_at?: string;
          id?: string;
          role: string;
        };
        Update: {
          chat_id?: string;
          content?: string;
          created_at?: string;
          id?: string;
          role?: string;
        };
        Relationships: [];
      };
      lesson_chats: {
        Row: {
          created_at: string;
          id: string;
          lesson_id: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          lesson_id: string;
          title?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          lesson_id?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      lesson_mindmaps: {
        Row: {
          created_at: string;
          created_by: string;
          graph: Json;
          id: string;
          lesson_id: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          graph?: Json;
          id?: string;
          lesson_id: string;
          title?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          graph?: Json;
          id?: string;
          lesson_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      lesson_progress: {
        Row: {
          client_updated_at: string;
          created_at: string;
          id: string;
          last_position: string | null;
          lesson_id: string;
          progress_percent: number;
          status: Database["public"]["Enums"]["progress_status"];
          synced_at: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          client_updated_at?: string;
          created_at?: string;
          id?: string;
          last_position?: string | null;
          lesson_id: string;
          progress_percent?: number;
          status?: Database["public"]["Enums"]["progress_status"];
          synced_at?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          client_updated_at?: string;
          created_at?: string;
          id?: string;
          last_position?: string | null;
          lesson_id?: string;
          progress_percent?: number;
          status?: Database["public"]["Enums"]["progress_status"];
          synced_at?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      lesson_summaries: {
        Row: {
          content: string;
          created_at: string;
          created_by: string;
          id: string;
          key_points: Json;
          length: string;
          lesson_id: string;
          updated_at: string;
        };
        Insert: {
          content: string;
          created_at?: string;
          created_by: string;
          id?: string;
          key_points?: Json;
          length?: string;
          lesson_id: string;
          updated_at?: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          key_points?: Json;
          length?: string;
          lesson_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      lessons: {
        Row: {
          asset_url: string | null;
          content_text: string;
          content_type: Database["public"]["Enums"]["lesson_content_type"];
          course_id: string;
          created_at: string;
          downloadable: boolean;
          duration_minutes: number;
          id: string;
          sort_order: number;
          summary: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          asset_url?: string | null;
          content_text?: string;
          content_type?: Database["public"]["Enums"]["lesson_content_type"];
          course_id: string;
          created_at?: string;
          downloadable?: boolean;
          duration_minutes?: number;
          id?: string;
          sort_order?: number;
          summary?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          asset_url?: string | null;
          content_text?: string;
          content_type?: Database["public"]["Enums"]["lesson_content_type"];
          course_id?: string;
          created_at?: string;
          downloadable?: boolean;
          duration_minutes?: number;
          id?: string;
          sort_order?: number;
          summary?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lessons_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
        ];
      };
      personal_notes: {
        Row: {
          color: string;
          content: string;
          created_at: string;
          id: string;
          lesson_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          color?: string;
          content?: string;
          created_at?: string;
          id?: string;
          lesson_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          color?: string;
          content?: string;
          created_at?: string;
          id?: string;
          lesson_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      personal_sources: {
        Row: {
          content: string;
          created_at: string;
          id: string;
          source_type: string;
          title: string;
          updated_at: string;
          url: string | null;
          user_id: string;
        };
        Insert: {
          content?: string;
          created_at?: string;
          id?: string;
          source_type?: string;
          title: string;
          updated_at?: string;
          url?: string | null;
          user_id: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          id?: string;
          source_type?: string;
          title?: string;
          updated_at?: string;
          url?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      platform_admin_allowlist: {
        Row: {
          created_at: string;
          email: string;
          id: string;
          is_active: boolean;
          note: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          email: string;
          id?: string;
          is_active?: boolean;
          note?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          id?: string;
          is_active?: boolean;
          note?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      point_rules: {
        Row: {
          code: string;
          created_at: string;
          daily_limit: number | null;
          is_active: boolean;
          points: number;
          title_ar: string;
          updated_at: string;
        };
        Insert: {
          code: string;
          created_at?: string;
          daily_limit?: number | null;
          is_active?: boolean;
          points: number;
          title_ar: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          daily_limit?: number | null;
          is_active?: boolean;
          points?: number;
          title_ar?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_analytics_snapshots: {
        Row: {
          created_at: string;
          generated_at: string;
          id: string;
          metrics: Json;
        };
        Insert: {
          created_at?: string;
          generated_at?: string;
          id?: string;
          metrics?: Json;
        };
        Update: {
          created_at?: string;
          generated_at?: string;
          id?: string;
          metrics?: Json;
        };
        Relationships: [];
      };
      points_transactions: {
        Row: {
          action_type: string;
          created_at: string;
          id: string;
          idempotency_key: string | null;
          metadata: Json;
          points_change: number;
          reason: string;
          related_course_id: string | null;
          related_curriculum_lesson_id: string | null;
          related_lesson_id: string | null;
          related_lesson_part_id: string | null;
          related_quiz_id: string | null;
          user_id: string;
        };
        Insert: {
          action_type: string;
          created_at?: string;
          id?: string;
          idempotency_key?: string | null;
          metadata?: Json;
          points_change: number;
          reason?: string;
          related_course_id?: string | null;
          related_curriculum_lesson_id?: string | null;
          related_lesson_id?: string | null;
          related_lesson_part_id?: string | null;
          related_quiz_id?: string | null;
          user_id: string;
        };
        Update: {
          action_type?: string;
          created_at?: string;
          id?: string;
          idempotency_key?: string | null;
          metadata?: Json;
          points_change?: number;
          reason?: string;
          related_course_id?: string | null;
          related_curriculum_lesson_id?: string | null;
          related_lesson_id?: string | null;
          related_lesson_part_id?: string | null;
          related_quiz_id?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string;
          id: string;
          preferred_language: string;
          student_grade_id: string | null;
          student_semester: number | null;
          student_track_id: string | null;
          theme_preference: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          display_name?: string;
          id?: string;
          preferred_language?: string;
          student_grade_id?: string | null;
          student_semester?: number | null;
          student_track_id?: string | null;
          theme_preference?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          id?: string;
          preferred_language?: string;
          student_grade_id?: string | null;
          student_semester?: number | null;
          student_track_id?: string | null;
          theme_preference?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      quiz_attempts: {
        Row: {
          answers: Json;
          client_attempt_id: string;
          client_updated_at: string;
          completed: boolean;
          created_at: string;
          id: string;
          quiz_id: string;
          score: number;
          synced_at: string | null;
          user_id: string;
        };
        Insert: {
          answers?: Json;
          client_attempt_id: string;
          client_updated_at?: string;
          completed?: boolean;
          created_at?: string;
          id?: string;
          quiz_id: string;
          score?: number;
          synced_at?: string | null;
          user_id: string;
        };
        Update: {
          answers?: Json;
          client_attempt_id?: string;
          client_updated_at?: string;
          completed?: boolean;
          created_at?: string;
          id?: string;
          quiz_id?: string;
          score?: number;
          synced_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_quiz_id_fkey";
            columns: ["quiz_id"];
            isOneToOne: false;
            referencedRelation: "quizzes";
            referencedColumns: ["id"];
          },
        ];
      };
      quiz_questions: {
        Row: {
          answer_text: string;
          correct_option: number;
          correct_options: Json;
          created_at: string;
          difficulty: string;
          explanation: string;
          grading_hint: string;
          id: string;
          image_data_url: string | null;
          options: Json;
          points: number;
          prompt: string;
          question_type: string;
          related_curriculum_lesson_id: string | null;
          related_curriculum_unit_id: string | null;
          quiz_id: string;
          source_reference: Json;
          sort_order: number;
        };
        Insert: {
          answer_text?: string;
          correct_option?: number;
          correct_options?: Json;
          created_at?: string;
          difficulty?: string;
          explanation?: string;
          grading_hint?: string;
          id?: string;
          image_data_url?: string | null;
          options?: Json;
          points?: number;
          prompt: string;
          question_type?: string;
          related_curriculum_lesson_id?: string | null;
          related_curriculum_unit_id?: string | null;
          quiz_id: string;
          source_reference?: Json;
          sort_order?: number;
        };
        Update: {
          answer_text?: string;
          correct_option?: number;
          correct_options?: Json;
          created_at?: string;
          difficulty?: string;
          explanation?: string;
          grading_hint?: string;
          id?: string;
          image_data_url?: string | null;
          options?: Json;
          points?: number;
          prompt?: string;
          question_type?: string;
          related_curriculum_lesson_id?: string | null;
          related_curriculum_unit_id?: string | null;
          quiz_id?: string;
          source_reference?: Json;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "quiz_questions_quiz_id_fkey";
            columns: ["quiz_id"];
            isOneToOne: false;
            referencedRelation: "quizzes";
            referencedColumns: ["id"];
          },
        ];
      };
      quizzes: {
        Row: {
          created_at: string;
          curriculum_book_id: string | null;
          curriculum_lesson_id: string | null;
          curriculum_unit_id: string | null;
          generated_by: string | null;
          id: string;
          is_ai_generated: boolean;
          lesson_id: string | null;
          passing_score: number;
          quiz_scope: string;
          source_references: Json;
          title: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          curriculum_book_id?: string | null;
          curriculum_lesson_id?: string | null;
          curriculum_unit_id?: string | null;
          generated_by?: string | null;
          id?: string;
          is_ai_generated?: boolean;
          lesson_id?: string | null;
          passing_score?: number;
          quiz_scope?: string;
          source_references?: Json;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          curriculum_book_id?: string | null;
          curriculum_lesson_id?: string | null;
          curriculum_unit_id?: string | null;
          generated_by?: string | null;
          id?: string;
          is_ai_generated?: boolean;
          lesson_id?: string | null;
          passing_score?: number;
          quiz_scope?: string;
          source_references?: Json;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quizzes_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      source_chat_messages: {
        Row: {
          chat_id: string;
          content: string;
          created_at: string;
          id: string;
          role: string;
        };
        Insert: {
          chat_id: string;
          content: string;
          created_at?: string;
          id?: string;
          role: string;
        };
        Update: {
          chat_id?: string;
          content?: string;
          created_at?: string;
          id?: string;
          role?: string;
        };
        Relationships: [];
      };
      source_chats: {
        Row: {
          created_at: string;
          id: string;
          source_id: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          source_id: string;
          title?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          source_id?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      student_point_balances: {
        Row: {
          balance: number;
          current_streak: number;
          last_activity_date: string | null;
          lifetime_earned: number;
          lifetime_spent: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          balance?: number;
          current_streak?: number;
          last_activity_date?: string | null;
          lifetime_earned?: number;
          lifetime_spent?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          balance?: number;
          current_streak?: number;
          last_activity_date?: string | null;
          lifetime_earned?: number;
          lifetime_spent?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      student_badges: {
        Row: {
          badge_id: string;
          earned_at: string;
          id: string;
          source_id: string | null;
          source_type: string;
          user_id: string;
        };
        Insert: {
          badge_id: string;
          earned_at?: string;
          id?: string;
          source_id?: string | null;
          source_type?: string;
          user_id: string;
        };
        Update: {
          badge_id?: string;
          earned_at?: string;
          id?: string;
          source_id?: string | null;
          source_type?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      sync_events: {
        Row: {
          client_created_at: string;
          client_event_id: string;
          created_at: string;
          entity_id: string;
          entity_type: string;
          id: string;
          last_error: string | null;
          operation: string;
          payload: Json;
          retry_count: number;
          status: Database["public"]["Enums"]["sync_event_status"];
          synced_at: string | null;
          user_id: string;
        };
        Insert: {
          client_created_at?: string;
          client_event_id: string;
          created_at?: string;
          entity_id: string;
          entity_type: string;
          id?: string;
          last_error?: string | null;
          operation: string;
          payload?: Json;
          retry_count?: number;
          status?: Database["public"]["Enums"]["sync_event_status"];
          synced_at?: string | null;
          user_id: string;
        };
        Update: {
          client_created_at?: string;
          client_event_id?: string;
          created_at?: string;
          entity_id?: string;
          entity_type?: string;
          id?: string;
          last_error?: string | null;
          operation?: string;
          payload?: Json;
          retry_count?: number;
          status?: Database["public"]["Enums"]["sync_event_status"];
          synced_at?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      teacher_subscriptions: {
        Row: {
          can_create_courses: boolean;
          can_publish: boolean;
          created_at: string;
          currency: string;
          current_period_end: string | null;
          current_period_start: string;
          id: string;
          monthly_fee: number;
          notes: string;
          plan_name: string;
          status: string;
          teacher_id: string;
          updated_at: string;
        };
        Insert: {
          can_create_courses?: boolean;
          can_publish?: boolean;
          created_at?: string;
          currency?: string;
          current_period_end?: string | null;
          current_period_start?: string;
          id?: string;
          monthly_fee?: number;
          notes?: string;
          plan_name?: string;
          status?: string;
          teacher_id: string;
          updated_at?: string;
        };
        Update: {
          can_create_courses?: boolean;
          can_publish?: boolean;
          created_at?: string;
          currency?: string;
          current_period_end?: string | null;
          current_period_start?: string;
          id?: string;
          monthly_fee?: number;
          notes?: string;
          plan_name?: string;
          status?: string;
          teacher_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_platform_metrics: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      award_student_points: {
        Args: {
          _action_type: string;
          _idempotency_key?: string | null;
          _metadata?: Json;
          _points?: number | null;
          _reason?: string | null;
          _related_course_id?: string | null;
          _related_curriculum_lesson_id?: string | null;
          _related_lesson_id?: string | null;
          _related_lesson_part_id?: string | null;
          _related_quiz_id?: string | null;
          _target_user_id?: string | null;
        };
        Returns: Json;
      };
      current_admin_access: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      claim_initial_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      ensure_user_account: {
        Args: Record<PropertyKey, never>;
        Returns: {
          display_name: string | null;
          role: Database["public"]["Enums"]["app_role"] | null;
        }[];
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_platform_admin: {
        Args: {
          _user_id: string;
        };
        Returns: boolean;
      };
      get_leaderboard: {
        Args: {
          _grade_id?: string | null;
          _limit?: number | null;
          _semester?: number | null;
        };
        Returns: {
          display_name: string;
          grade_name: string | null;
          monthly_points: number;
          points: number;
          rank: number;
          semester: number | null;
          user_id: string;
          weekly_points: number;
        }[];
      };
      spend_ai_points: {
        Args: {
          _feature_code: string;
          _metadata?: Json;
          _output_id?: string | null;
          _related_lesson_id?: string | null;
        };
        Returns: Json;
      };
    };
    Enums: {
      app_role: "admin" | "teacher" | "student";
      lesson_content_type: "text" | "pdf" | "video";
      progress_status: "not_started" | "in_progress" | "completed";
      sync_event_status: "pending" | "synced" | "failed";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "teacher", "student"],
      lesson_content_type: ["text", "pdf", "video"],
      progress_status: ["not_started", "in_progress", "completed"],
      sync_event_status: ["pending", "synced", "failed"],
    },
  },
} as const;
